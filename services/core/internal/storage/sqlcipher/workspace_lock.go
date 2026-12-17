//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package sqlcipher

import (
	"context"
	"errors"
	"os"
	"sync"
)

var ErrWorkspaceLocked = errors.New("sqlcipher: workspace is locked by another operation")

// workspaceFileLock uses a stable, empty sidecar solely for cross-process lock
// identity. It never stores a path, key, evidence, or accounting data.
type workspaceFileLock struct {
	closeErr  error
	closeOnce sync.Once
	handle    *os.File
}

func acquireWorkspaceFileLock(databasePath string, exclusive bool) (*workspaceFileLock, error) {
	lockPath := databasePath + ".lock"
	initial, statErr := os.Lstat(lockPath)
	flags := os.O_RDWR
	if os.IsNotExist(statErr) {
		flags |= os.O_CREATE | os.O_EXCL
	} else if statErr != nil || validateDatabaseFileSecurity(initial) != nil || initial.Size() != 0 {
		return nil, ErrDatabasePermissions
	}
	handle, err := os.OpenFile(lockPath, flags, 0o600)
	if os.IsExist(err) && flags&os.O_EXCL != 0 {
		initial, statErr = os.Lstat(lockPath)
		if statErr != nil || validateDatabaseFileSecurity(initial) != nil || initial.Size() != 0 {
			return nil, ErrDatabasePermissions
		}
		handle, err = os.OpenFile(lockPath, os.O_RDWR, 0)
	}
	if err != nil {
		return nil, ErrDatabasePermissions
	}
	identity, err := handle.Stat()
	if err != nil || validateDatabaseFileSecurity(identity) != nil || identity.Size() != 0 ||
		(initial != nil && !os.SameFile(initial, identity)) {
		_ = handle.Close()
		return nil, ErrDatabaseIdentity
	}
	if err := lockWorkspaceFile(handle, exclusive); err != nil {
		_ = handle.Close()
		return nil, ErrWorkspaceLocked
	}
	return &workspaceFileLock{handle: handle}, nil
}

func (lock *workspaceFileLock) close() error {
	if lock == nil {
		return nil
	}
	lock.closeOnce.Do(func() {
		lock.closeErr = errors.Join(unlockWorkspaceFile(lock.handle), lock.handle.Close())
	})
	return lock.closeErr
}

// WithSetupExpiryLock excludes other workspace users from the proof of expiry
// through cleanup. Ordinary opens take a shared lock and may migrate a file;
// here the inspection must neither create nor upgrade a database. Close the
// database before cleanup (required on Windows), retaining the sidecar lock.
func WithSetupExpiryLock(ctx context.Context, path string, key []byte, inspect func(*Database) error, cleanup func() error) (result error) {
	cleaned, err := validateDatabasePath(path)
	if err != nil {
		return err
	}
	lock, err := acquireWorkspaceFileLock(cleaned, true)
	if err != nil {
		return err
	}
	defer func() { result = errors.Join(result, lock.close()) }()
	if _, err := os.Lstat(cleaned); os.IsNotExist(err) {
		if err := inspect(nil); err != nil {
			return err
		}
	} else {
		db, err := openDatabase(ctx, cleaned, key, openBoundaryHooks{withoutWorkspaceLock: true, existingOnly: true})
		if err != nil {
			return err
		}
		err = db.IntegrityCheck(ctx)
		if err == nil {
			err = inspect(db)
		}
		if err = errors.Join(err, db.Close()); err != nil {
			return err
		}
		if err := verifyDatabaseIdentity(cleaned, db.identity.file, db.identity.parent); err != nil {
			return err
		}
	}
	if err := ctx.Err(); err != nil {
		return err
	}
	return cleanup()
}
