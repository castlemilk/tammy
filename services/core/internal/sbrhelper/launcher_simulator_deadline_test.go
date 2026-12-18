//go:build darwin && arm64 && cgo

package sbrhelper

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/tammyapp/tammy/services/core/internal/sbrprofile"
)

// The child has its own wait timer. Model it delivering the deadline frame
// and exiting cleanly at the wire deadline, before the parent context's timer
// notification is observed. Do not depend on scheduler timing in the test.
func TestLauncherSimulatorDeadlineAtCleanHelperExit(t *testing.T) {
	start := time.Now().UTC().Truncate(time.Millisecond)
	const requestID = "018bcfe5-6800-7000-8000-000000000001"
	cases := []struct {
		name          string
		simulatorCase SimulatorCase
		frame         string
		wantDeadline  bool
	}{
		{"known timeout at boundary", SimulatorTimeout, "deadline", true},
		{"unmatched timeout frame", SimulatorTimeout, "wrong ID", false},
		{"unmatched profile", SimulatorTimeout, "wrong profile", false},
		{"malformed timeout frame", SimulatorTimeout, "malformed", false},
		{"extra bytes after timeout frame", SimulatorTimeout, "trailing bytes", false},
		{"wrong outcome at boundary", SimulatorTimeout, "accepted", false},
		{"late result in other diagnostic", SimulatorAccepted, "deadline", false},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			root, err := os.MkdirTemp(launcherRepositoryRoot(t), ".sbr-offline-deadline-test-")
			if err != nil {
				t.Fatal(err)
			}
			t.Cleanup(func() { _ = os.RemoveAll(root) })

			helper := []byte("synthetic simulator helper fixture")
			helperPath := filepath.Join(root, "helper")
			writeLauncherFile(t, helperPath, helper, 0o500)
			base := filepath.Join(root, "runtime")
			if err := os.Mkdir(base, 0o700); err != nil {
				t.Fatal(err)
			}
			profile := writeLauncherProfile(t, root, helper, start)

			request := scopedLauncherFixture(Request{
				ProtocolVersion: ProtocolVersion, RequestID: requestID,
				Operation: OperationFixture, Environment: EnvironmentSimulator,
				DeadlineMillis: start.Add(time.Minute).UnixMilli(), SimulatorCase: c.simulatorCase,
			})
			response := NewErrorResponse(request.RequestID, StableErrorDeadlineExpired)
			response.ProfileFingerprint = bytes.Clone(request.ProfileFingerprint)
			response.RegistrationFingerprint = bytes.Clone(request.RegistrationFingerprint)
			response.ComponentFingerprint = bytes.Clone(request.ComponentFingerprint)
			response.ComponentVersion = request.ComponentVersion
			switch c.frame {
			case "wrong ID":
				response.RequestID = "018bcfe5-6800-7000-8000-000000000002"
			case "wrong profile":
				response.ProfileFingerprint[0] ^= 1
			case "accepted":
				response.Outcome = OutcomeOK
				response.StableErrorCode = ""
				response.RedactedResult = ResultFixtureSelected
				response.SimulatorState = SimulatorStateAccepted
				response.SimulatorCase = SimulatorAccepted
			}

			launcher := NewLauncher(launcherLocator{sbrprofile.ResourceSet{
				HelperPath: helperPath, TrustedRuntimeBase: base,
			}})
			installFakeCodeIdentity(launcher)
			observed := start
			launcher.now = func() time.Time { return observed }
			launches := 0
			launcher.run = func(ctx context.Context, _ string, _ []string, _ []byte, _ []*os.File, verifyAuthority func() error, _ childVerifier) ([]byte, error) {
				if err := ctx.Err(); err != nil {
					t.Fatalf("parent timer fired in deterministic replay: %v", err)
				}
				if err := verifyAuthority(); err != nil {
					t.Fatalf("fixture authority: %v", err)
				}
				launches++
				observed = time.UnixMilli(request.DeadlineMillis)
				if c.frame == "malformed" {
					return []byte{0}, nil
				}
				payload, err := EncodeResponse(response)
				if err != nil {
					t.Fatalf("fixture response: %v", err)
				}
				defer zeroBytes(payload)
				var frame bytes.Buffer
				if err := WriteFrame(&frame, payload); err != nil {
					t.Fatal(err)
				}
				if c.frame == "trailing bytes" {
					frame.WriteByte(0)
				}
				return frame.Bytes(), nil
			}

			got, err := launcher.Launch(context.Background(), profile, request)
			if got.Outcome != 0 || launches != 1 {
				t.Fatalf("expired fixture returned data or relaunched: outcome=%v launches=%d", got.Outcome, launches)
			}
			if c.wantDeadline {
				var coded interface{ Code() string }
				if !errors.As(err, &coded) || coded.Code() != string(StableErrorDeadlineExpired) {
					t.Fatalf("clean exit with deadline frame = %v, want %s", err, StableErrorDeadlineExpired)
				}
			} else if !errors.Is(err, errMalformedHelperResponse) {
				t.Fatalf("unexpected fixture response classified as %v, want invalid response", err)
			}
		})
	}
}
