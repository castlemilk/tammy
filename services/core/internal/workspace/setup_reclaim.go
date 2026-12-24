//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package workspace

import (
	"context"
	"crypto/hmac"
	"errors"
	"os"
	"reflect"

	tammyv1 "github.com/tammyapp/tammy/services/core/internal/gen/tammy/v1"
	"github.com/tammyapp/tammy/services/core/internal/storage/sqlcipher"
)

// prepareSetupDestination runs only for a new setup ID. The catalogue is a
// reservation, not proof that a confirmation failed to commit.
func (service *Service) prepareSetupDestination(ctx context.Context, path string) error {
	record, err := service.repository.ByPath(ctx, path)
	if errors.Is(err, ErrWorkspaceNotFound) {
		return service.requireRuntimeAdmission("", false)
	}
	if err != nil {
		return err
	}
	if err := service.requireRuntimeAdmission(record.ID, true); err != nil {
		return err
	}
	if record.DatabasePath != path || record.HeaderPath != path+".header" ||
		record.State != tammyv1.WorkspaceState_WORKSPACE_STATE_PENDING_RECOVERY ||
		(record.SetupPhase != "reserved" && record.SetupPhase != "ready") ||
		record.SetupExpires <= 0 || service.clock.Now().Unix() < record.SetupExpires {
		return ErrWorkspaceExists
	}

	// Check an open runtime before relinquishing its shared lock. In particular,
	// do not close it when confirmation committed but the catalogue save failed.
	live := service.active[record.ID]
	if live != nil {
		if err := service.checkSetupExpiry(ctx, record, live.storage); err != nil {
			return err
		}
	}
	material, err := service.openSetupMaterial(record.SetupID, record.SetupMaterialEncrypted)
	if err != nil {
		return err
	}
	defer material.destroy()
	if material.InitialHeader.WorkspaceID != record.ID || material.InitialHeader.Version != record.Version ||
		(live != nil && !hmac.Equal(live.dek, material.DEK)) {
		return ErrKeyMaterial
	}
	service.closeRuntime(record.ID)
	// Re-read under exclusive lock: a concurrent confirmation could have
	// committed while the shared runtime was being closed.
	return sqlcipher.WithSetupExpiryLock(ctx, path, material.DEK, func(db *sqlcipher.Database) error {
		current, err := service.repository.ByPath(ctx, path)
		if err != nil || !reflect.DeepEqual(current, record) {
			return ErrWorkspaceExists
		}
		if db == nil {
			// A crash before storage.Create leaves only a reservation. An
			// orphan header or journal is not ours to delete.
			if record.SetupPhase != "reserved" {
				return ErrWorkspaceExists
			}
			for _, suffix := range []string{".header", "-journal", "-shm", "-wal"} {
				if _, err := os.Lstat(path + suffix); !os.IsNotExist(err) {
					return ErrWorkspaceExists
				}
			}
			return nil
		}
		return service.checkSetupExpiry(ctx, record, &sqlCipherStorageHandle{database: db})
	}, func() error {
		return service.expirePendingSetup(ctx, record)
	})
}

func (service *Service) checkSetupExpiry(ctx context.Context, record workspaceRecord, storage StorageHandle) error {
	if storage == nil || storage.Database() == nil {
		return ErrWorkspaceExists
	}
	_, headerErr := os.Lstat(record.HeaderPath)
	if !storage.HeaderOperationCommitted(ctx, record.SetupID, record.Version) {
		// A failed CREATE transaction leaves the migrated database but no
		// workspace aggregate. Never interpret a read error as "no commit".
		var count int
		if record.SetupPhase != "reserved" || !os.IsNotExist(headerErr) ||
			storage.Database().QueryRowContext(ctx, `SELECT
				(SELECT count(*) FROM header_operation_ids) +
				(SELECT count(*) FROM workspace_metadata WHERE key = ?)`, authoritativeWorkspaceRecordKey).Scan(&count) != nil || count != 0 {
			return ErrWorkspaceExists
		}
		return nil
	}
	authoritative, err := storage.LoadWorkspaceRecord(ctx)
	if err != nil || authoritative.DatabasePath != record.DatabasePath || authoritative.HeaderPath != record.HeaderPath {
		return ErrWorkspaceExists
	}
	if _, committed := committedRecoveryConfirmation(record, authoritative); committed {
		if service.active[record.ID] == nil {
			// A fresh create is not an unlock after a restart.
			authoritative.State = tammyv1.WorkspaceState_WORKSPACE_STATE_LOCKED
		}
		if err := service.convergeTerminalSetup(ctx, record, authoritative); err != nil {
			return err
		}
		return ErrWorkspaceExists
	}
	if authoritative.ID != record.ID || authoritative.SetupID != record.SetupID || authoritative.Version != record.Version ||
		authoritative.SetupSemanticHash != record.SetupSemanticHash || authoritative.SetupExpires != record.SetupExpires ||
		authoritative.State != tammyv1.WorkspaceState_WORKSPACE_STATE_PENDING_RECOVERY || authoritative.SetupConfirmationHash != "" ||
		(authoritative.SetupPhase != "database" && authoritative.SetupPhase != "ready") {
		return ErrWorkspaceExists
	}
	if os.IsNotExist(headerErr) && record.SetupPhase == "reserved" && authoritative.SetupPhase == "database" {
		return nil // interrupted between CREATE and header initialization
	}
	header, err := NewHeaderStore(record.HeaderPath, service.headerAuthKey)
	if err != nil {
		return err
	}
	defer header.Close()
	slots, err := header.Slots()
	if err != nil || slots[0].WorkspaceID != record.ID || slots[0].OperationID != record.SetupID ||
		slots[0].Version != record.Version || slots[1].Version != 0 {
		return ErrHeaderOperation
	}
	return nil
}
