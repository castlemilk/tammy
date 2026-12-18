package restore

import (
	"bytes"
	"context"
	"crypto/ed25519"
	"crypto/sha256"
	"errors"
	"os"
	"path/filepath"
	"testing"
	"time"

	"github.com/tammyapp/tammy/services/core/internal/backup"
)

type trustResolverFunc func(context.Context, string) (backup.TrustAnchor, error)

func (function trustResolverFunc) ResolveRestoreTrust(ctx context.Context, workspaceID string) (backup.TrustAnchor, error) {
	return function(ctx, workspaceID)
}

type activeMutatingStager struct {
	activePath string
	calls      int
}

func (stager *activeMutatingStager) ReserveRestoreArtifacts(_ context.Context, operationID, workspaceID string) (*RestoreArtifactReservation, error) {
	return testRestoreArtifactReservation(operationID, workspaceID), nil
}

func (stager *activeMutatingStager) ReleaseRestoreArtifacts(context.Context, *RestoreArtifactReservation) error {
	return nil
}

func (stager *activeMutatingStager) Stage(_ context.Context, _ StageRequest) (*StagedWorkspace, error) {
	stager.calls++
	if err := os.WriteFile(stager.activePath, []byte("invalid restore touched active bytes"), 0o600); err != nil {
		return nil, err
	}
	return &StagedWorkspace{Handle: "unexpected-active-stage"}, nil
}

func (stager *activeMutatingStager) DiscardStaged(context.Context, *StagedWorkspace) error {
	return nil
}

// Match the two reserved objects and the extra header commitment written by
// backup.Service.Create, independently of the restore-side validation.
func restoreFixtureMembers(database []byte) ([]backup.Object, []byte) {
	header := []byte("synthetic workspace header")
	digest := sha256.Sum256(header)
	return []backup.Object{
		{Path: "database/workspace.db", Provider: "workspace", ProviderVersion: 1, Bytes: database},
		{Path: "workspace/header.pb", Provider: "workspace", ProviderVersion: 1, Bytes: header},
	}, digest[:]
}

func TestRestoreServiceRejectsWrongPasswordAndTamperWithoutTouchingActiveBytes(t *testing.T) {
	workspaceID := "018f0000-0000-7000-8000-000000000001"
	operationID := "018f0000-0000-7000-8000-000000000099"
	seed := sha256.Sum256([]byte("restore service signing key"))
	privateKey := ed25519.NewKeyFromSeed(seed[:])
	passphrase := []byte("correct horse battery staple")
	objects, headerHash := restoreFixtureMembers([]byte("verified staged database"))
	input := backup.ArchiveInput{
		WorkspaceID: workspaceID, SchemaVersion: 3, AppVersion: "0.1.0", AuditGeneration: 2, AuditSequence: 7,
		AuditHead: bytes.Repeat([]byte{0x42}, sha256.Size), AuditRoot: bytes.Repeat([]byte{0x43}, sha256.Size),
		SigningKeyID: "018f0000-0000-7000-8000-000000000002", SigningKeyEpoch: 1,
		WorkspaceHeaderHash:   headerHash,
		MigrationManifestHash: bytes.Repeat([]byte{0x45}, sha256.Size),
		Objects:               objects,
	}
	seal := func(input backup.ArchiveInput) []byte {
		t.Helper()
		archive, err := backup.Seal(input, passphrase, privateKey, bytes.NewReader(bytes.Repeat([]byte{0x7a}, 128)))
		if err != nil {
			t.Fatal(err)
		}
		return archive
	}
	archive := seal(input)
	missingHeader := input
	missingHeader.Objects = objects[:1]
	missingDatabase := input
	missingDatabase.Objects = objects[1:]
	wrongDigest := input
	wrongDigest.WorkspaceHeaderHash = tamperLastByte(headerHash)
	wrongProvider := input
	wrongProvider.Objects = append([]backup.Object(nil), objects...)
	wrongProvider.Objects[1].Provider = "rules"
	wrongVersion := input
	wrongVersion.Objects = append([]backup.Object(nil), objects...)
	wrongVersion.Objects[0].ProviderVersion = 2
	trust := backup.TrustAnchor{WorkspaceID: workspaceID, AuditGeneration: input.AuditGeneration,
		AuditRoot: input.AuditRoot, SigningKeyID: input.SigningKeyID, SigningKeyEpoch: input.SigningKeyEpoch,
		PublicKey: privateKey.Public().(ed25519.PublicKey)}
	registry, err := NewProviderRegistry([]ProviderRegistration{{Name: "workspace", Version: 1,
		Validator: validatorFunc(func(context.Context, ValidationInput) error {
			t.Error("invalid workspace archive reached provider validation")
			return ErrProviderRegistry
		})}})
	if err != nil {
		t.Fatal(err)
	}

	var firstExternalError string
	for _, test := range []struct {
		name       string
		archive    []byte
		passphrase []byte
		wantErr    error
	}{
		{name: "wrong_password", archive: archive, passphrase: []byte("wrong synthetic archive passphrase"), wantErr: backup.ErrArchiveSecret},
		{name: "tampered_archive", archive: tamperLastByte(archive), passphrase: passphrase, wantErr: backup.ErrArchiveSecret},
		{name: "truncated_archive", archive: archive[:len(archive)-1], passphrase: passphrase, wantErr: backup.ErrArchiveFormat},
		{name: "missing_header", archive: seal(missingHeader), passphrase: passphrase, wantErr: backup.ErrArchiveFormat},
		{name: "missing_database", archive: seal(missingDatabase), passphrase: passphrase, wantErr: backup.ErrArchiveFormat},
		{name: "inconsistent_signed_header", archive: seal(wrongDigest), passphrase: passphrase, wantErr: backup.ErrArchiveFormat},
		{name: "wrong_header_provider", archive: seal(wrongProvider), passphrase: passphrase, wantErr: backup.ErrArchiveFormat},
		{name: "wrong_database_version", archive: seal(wrongVersion), passphrase: passphrase, wantErr: backup.ErrArchiveFormat},
	} {
		t.Run(test.name, func(t *testing.T) {
			directory := t.TempDir()
			activePath := filepath.Join(directory, "workspace.db")
			activeBytes := []byte("current active workspace must remain exact")
			if err := os.WriteFile(activePath, activeBytes, 0o600); err != nil {
				t.Fatal(err)
			}
			before := sha256.Sum256(activeBytes)
			stager := &activeMutatingStager{activePath: activePath}
			harness := &restoreOrchestrationHarness{active: "original", trust: trust, stagerOverride: stager}
			config := harness.config(registry)
			config.Trust = trustResolverFunc(func(_ context.Context, gotWorkspaceID string) (backup.TrustAnchor, error) {
				if gotWorkspaceID != workspaceID {
					t.Fatalf("trust workspace = %q, want %q", gotWorkspaceID, workspaceID)
				}
				return trust, nil
			})
			service, err := NewService(config)
			if err != nil {
				t.Fatal(err)
			}
			result, err := service.Restore(context.Background(), RestoreRequest{OperationID: operationID,
				WorkspaceID: workspaceID, Archive: test.archive, Passphrase: test.passphrase,
				Proof: &AdminTOTPProof{AdminUserID: "018f0000-0000-7000-8000-000000000010",
					Password: []byte("administrator-password"), TOTP: "123456", IssuedAt: time.Unix(1_720_000_000, 0).UTC(),
					ReplayKey: "018f0000-0000-7000-8000-000000000011"}})
			if result != nil || !errors.Is(err, ErrRestore) || !errors.Is(err, test.wantErr) {
				t.Fatalf("Restore() returned result=%t and error=%v, want rejection with %v", result != nil, err, test.wantErr)
			}
			if test.wantErr == backup.ErrArchiveSecret {
				if firstExternalError == "" {
					firstExternalError = err.Error()
				} else if err.Error() != firstExternalError {
					t.Fatalf("authenticated-decrypt oracle: first=%q current=%q", firstExternalError, err.Error())
				}
			}
			if harness.journalState != 0 {
				t.Fatalf("unexpected journal state after rejection: %v", harness.journalState)
			}
			if stager.calls != 0 {
				t.Fatalf("stager calls = %d, want 0 for an invalid archive", stager.calls)
			}
			afterBytes, readErr := os.ReadFile(activePath)
			if readErr != nil {
				t.Fatal(readErr)
			}
			after := sha256.Sum256(afterBytes)
			if before != after || !bytes.Equal(afterBytes, activeBytes) {
				t.Fatalf("active bytes changed: before=%x after=%x", before, after)
			}
		})
	}
}

func tamperLastByte(input []byte) []byte {
	output := append([]byte(nil), input...)
	output[len(output)-1] ^= 0x01
	return output
}
