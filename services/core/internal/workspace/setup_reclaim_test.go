//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package workspace

import (
	"bytes"
	"context"
	"errors"
	"os"
	"path/filepath"
	"reflect"
	"testing"
	"time"

	"connectrpc.com/connect"
	tammyv1 "github.com/tammyapp/tammy/services/core/internal/gen/tammy/v1"
	"github.com/tammyapp/tammy/services/core/internal/platform/faults"
)

const (
	strandedID    = "01890f3c-7b2e-7cc4-98c4-dc0c0c0739e1"
	replacementID = "01890f3c-7b2e-7cc4-98c4-dc0c0c0739e2"
)

func retrySetup(id string) *connect.Request[tammyv1.CreateWorkspaceRequest] {
	return connect.NewRequest(testCreateWorkspaceRequest(id, "administrator-password-long-enough"))
}

func TestFreshSetupReclaimsOnlyExpiredPendingDestination(t *testing.T) {
	for _, point := range []string{"create.after_reservation", "create.after_database", "create.after_database_commit", "create.after_header", "ready"} {
		t.Run(point, func(t *testing.T) {
			ctx := context.Background()
			h := newWorkspaceHarness(t)
			var interruption error
			if point != "ready" {
				interruption = errors.New("setup interrupted")
				h.failures.failures[point] = interruption
			}
			if _, err := h.service.CreateWorkspace(ctx, retrySetup(strandedID)); !errors.Is(err, interruption) {
				t.Fatalf("unexpected result at %s: %v", point, err)
			}
			old, err := h.repository.ByPath(ctx, h.databasePath)
			if err != nil {
				t.Fatal(err)
			}
			if got, err := h.service.CreateWorkspace(ctx, retrySetup(replacementID)); err == nil || got != nil {
				t.Fatal("stole an unexpired reservation")
			}
			*h.now = h.now.Add(15 * time.Minute)
			created, err := h.service.CreateWorkspace(ctx, retrySetup(replacementID))
			if err != nil {
				t.Fatalf("new setup ID in same folder: %v", err)
			}
			defer h.service.closeRuntime(created.Msg.Workspace.Id)
			if created.Msg.Workspace.Id == old.ID || len(created.Msg.RecoverySecret.Utf8) == 0 || h.service.active[old.ID] != nil {
				t.Fatal("did not create a fresh workspace and secret")
			}
			expired, err := h.repository.BySetup(ctx, strandedID)
			if err != nil || expired.SetupPhase != "expired" || expired.DatabasePath != "" || expired.HeaderPath != "" ||
				len(expired.RecoveryGroupHashes)+len(expired.SetupMaterialEncrypted)+len(expired.RecoveryDisplayEncrypted) != 0 {
				t.Fatal("old reservation did not become a secret-free tombstone")
			}
			if _, err := h.service.ConfirmRecovery(ctx, connect.NewRequest(confirmationRequestFor(t, replacementID, created.Msg.RecoverySecret.Utf8))); err != nil {
				t.Fatalf("confirm replacement: %v", err)
			}
		})
	}
}

func TestFreshSetupPreservesCommittedConfirmation(t *testing.T) {
	for _, mode := range []string{"live", "restart"} {
		t.Run(mode, func(t *testing.T) {
			ctx := context.Background()
			path := filepath.Join(t.TempDir(), "catalogue.enc")
			key := bytes.Repeat([]byte{5}, 32)
			repo, err := NewFileRepository(path, key)
			if err != nil {
				t.Fatal(err)
			}
			h := newWorkspaceHarnessWithRepository(t, repo)
			created, err := h.service.CreateWorkspace(ctx, retrySetup(strandedID))
			if err != nil {
				t.Fatal(err)
			}
			id := created.Msg.Workspace.Id
			interruption := errors.New("crash before catalogue save")
			h.failures.failures["confirm_recovery.after_database_commit"] = interruption
			if _, err := h.service.ConfirmRecovery(ctx, connect.NewRequest(confirmationRequestFor(t, strandedID, created.Msg.RecoverySecret.Utf8))); !errors.Is(err, interruption) {
				t.Fatalf("missed confirmation checkpoint: %v", err)
			}
			if mode == "restart" {
				h.service.closeRuntime(id)
				h.config.Repository, err = NewFileRepository(path, key)
				if err != nil {
					t.Fatal(err)
				}
				h.service, err = NewService(h.config)
				if err != nil {
					t.Fatal(err)
				}
			}
			defer h.service.closeRuntime(id)
			*h.now = h.now.Add(16 * time.Minute)
			if got, err := h.service.CreateWorkspace(ctx, retrySetup(replacementID)); got != nil || !errors.Is(err, faults.New(faults.CodeValidation, nil)) {
				t.Fatalf("new setup must be refused without a secret: %v", err)
			}
			confirmed, err := h.config.Repository.ByPath(ctx, h.databasePath)
			if err != nil || confirmed.ID != id || confirmed.SetupPhase != "confirmed" || confirmed.SetupConfirmationHash == "" ||
				len(confirmed.SetupMaterialEncrypted)+len(confirmed.RecoveryDisplayEncrypted)+len(confirmed.RecoveryGroupHashes) != 0 {
				t.Fatalf("catalogue did not converge to original confirmation: phase=%s err=%v", confirmed.SetupPhase, err)
			}
			if h.audit.counts["RECOVERY_CONFIRMATION"] != 1 || *h.bootstrapCalls != 1 {
				t.Fatal("confirmation or bootstrap repeated")
			}
			if mode == "live" {
				if h.service.active[id] == nil {
					t.Fatal("closed confirmed runtime")
				}
				if _, err := h.service.LockWorkspace(ctx, connect.NewRequest(&tammyv1.LockWorkspaceRequest{})); err != nil {
					t.Fatal(err)
				}
			}
			unlocked, err := h.service.UnlockWorkspace(ctx, connect.NewRequest(unlockRequestFor("workspace-file-capability", "workspace-passphrase-long-enough")))
			if err != nil || unlocked.Msg.Workspace.Id != id {
				t.Fatalf("original workspace no longer unlocks: %v", err)
			}
		})
	}
}

func TestFreshSetupFailsClosedWithoutProof(t *testing.T) {
	for _, scenario := range []string{"invalid new passphrase", "wrong key", "different workspace ID", "different record", "another open handle", "other active workspace", "invalid header"} {
		t.Run(scenario, func(t *testing.T) {
			ctx := context.Background()
			h := newWorkspaceHarness(t)
			created, err := h.service.CreateWorkspace(ctx, retrySetup(strandedID))
			if err != nil {
				t.Fatal(err)
			}
			id := created.Msg.Workspace.Id
			runtime := h.service.active[id]
			record, err := h.repository.ByPath(ctx, h.databasePath)
			if err != nil {
				t.Fatal(err)
			}
			request := retrySetup(replacementID)
			switch scenario {
			case "invalid new passphrase":
				request.Msg.WorkspacePassphrase.Utf8 = []byte("x")
			case "wrong key", "different workspace ID":
				material, err := h.service.openSetupMaterial(record.SetupID, record.SetupMaterialEncrypted)
				if err != nil {
					t.Fatal(err)
				}
				if scenario == "wrong key" {
					material.DEK[0] ^= 1
				} else {
					material.InitialHeader.WorkspaceID = replacementID
				}
				record.SetupMaterialEncrypted, err = h.service.sealSetupMaterial(record.SetupID, *material)
				material.destroy()
				if err != nil {
					t.Fatal(err)
				}
				if err := h.repository.Save(ctx, record); err != nil {
					t.Fatal(err)
				}
				h.service.closeRuntime(id)
			case "different record":
				record.SetupSemanticHash = "different"
				if err := h.repository.Save(ctx, record); err != nil {
					t.Fatal(err)
				}
				h.service.closeRuntime(id)
			case "another open handle":
				defer h.service.closeRuntime(id)
				other, err := NewService(h.config)
				if err != nil {
					t.Fatal(err)
				}
				h.service = other
			case "other active workspace":
				h.service.closeRuntime(id)
				h.service.capabilities.(testCapabilities)["second"] = t.TempDir()
				other := retrySetup("01890f3c-7b2e-7cc4-98c4-dc0c0c0739e3")
				other.Msg.Destination.CapabilityId = "second"
				if _, err := h.service.CreateWorkspace(ctx, other); err != nil {
					t.Fatal(err)
				}
			case "invalid header":
				h.service.closeRuntime(id)
				if err := os.WriteFile(record.HeaderPath, []byte("not a valid header"), 0600); err != nil {
					t.Fatal(err)
				}
			}
			for activeID := range h.service.active {
				defer h.service.closeRuntime(activeID)
			}
			*h.now = h.now.Add(16 * time.Minute)
			if got, err := h.service.CreateWorkspace(ctx, request); err == nil || got != nil {
				t.Fatal("replaced workspace without proof")
			}
			preserved, err := h.repository.ByPath(ctx, h.databasePath)
			if err != nil || !reflect.DeepEqual(preserved, record) {
				t.Fatal("changed the catalogue")
			}
			for _, path := range []string{record.DatabasePath, record.HeaderPath} {
				if _, err := os.Stat(path); err != nil {
					t.Fatal(err)
				}
			}
			if scenario == "invalid new passphrase" && h.service.active[id] != runtime {
				t.Fatal("closed live runtime")
			}
		})
	}
}

// If removing the old files succeeded but the final catalogue save failed,
// replaying the old setup must not remove a subsequent owner's workspace.
func TestFreshSetupProtectedFromRetriedCleanup(t *testing.T) {
	ctx := context.Background()
	repo := &failNextWorkspaceSaveRepository{Repository: NewMemoryRepository()}
	h := newWorkspaceHarnessWithRepository(t, repo)
	if _, err := h.service.CreateWorkspace(ctx, retrySetup(strandedID)); err != nil {
		t.Fatal(err)
	}
	*h.now = h.now.Add(16 * time.Minute)
	h.failures.hooks["expire_pending.after_tombstone"] = func() {
		repo.failNext = errors.New("final save interrupted")
	}
	if _, err := h.service.CreateWorkspace(ctx, retrySetup(replacementID)); err == nil {
		t.Fatal("expected catalogue save failure")
	}
	created, err := h.service.CreateWorkspace(ctx, retrySetup(replacementID))
	if err != nil {
		t.Fatal(err)
	}
	defer h.service.closeRuntime(created.Msg.Workspace.Id)
	if _, err := h.service.ConfirmRecovery(ctx, connect.NewRequest(confirmationRequestFor(t, replacementID, created.Msg.RecoverySecret.Utf8))); err != nil {
		t.Fatal(err)
	}
	if _, err := h.service.LockWorkspace(ctx, connect.NewRequest(&tammyv1.LockWorkspaceRequest{})); err != nil {
		t.Fatal(err)
	}
	if _, err := h.service.CreateWorkspace(ctx, retrySetup(strandedID)); err == nil {
		t.Fatal("accepted expired setup ID")
	}
	unlocked, err := h.service.UnlockWorkspace(ctx, connect.NewRequest(unlockRequestFor("workspace-file-capability", "workspace-passphrase-long-enough")))
	if err != nil || unlocked.Msg.Workspace.Id != created.Msg.Workspace.Id {
		t.Fatalf("stale cleanup damaged replacement: %v", err)
	}
}
