//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

// Package testkit provides encrypted, public-contract-oriented test fixtures.
package testkit

import (
	"context"
	"os"
	"path/filepath"
	"sync"
	"testing"

	"github.com/tammyapp/tammy/services/core/internal/storage/sqlcipher"
)

// EncryptedWorkspace is a fully migrated ephemeral SQLCipher workspace.
type EncryptedWorkspace struct {
	Database *sqlcipher.Database
	Key      []byte
	Path     string
}

func NewEncryptedWorkspace(t testing.TB) *EncryptedWorkspace {
	return NewEncryptedWorkspaceAtVersion(t, 2)
}

// NewEncryptedWorkspaceAtVersion provides an explicit schema prefix for tests
// that use a current repository or exercise historical migration behavior.
func NewEncryptedWorkspaceAtVersion(t testing.TB, version uint32) *EncryptedWorkspace {
	t.Helper()
	path := filepath.Join(t.TempDir(), "workspace.db")
	key := make([]byte, sqlcipher.KeySize)
	for index := range key {
		key[index] = byte(index + 1)
	}
	if err := os.WriteFile(path, migratedWorkspace(t, key, version), 0o600); err != nil {
		t.Fatalf("copy migrated workspace: %v", err)
	}
	database, err := sqlcipher.Open(context.Background(), path, key)
	if err != nil {
		t.Fatalf("open encrypted workspace: %v", err)
	}
	workspace := &EncryptedWorkspace{Database: database, Key: key, Path: path}
	t.Cleanup(func() {
		_ = database.Close()
		for index := range workspace.Key {
			workspace.Key[index] = 0
		}
	})
	return workspace
}

var migratedWorkspaces = struct {
	sync.Mutex
	files map[uint32][]byte
}{files: map[uint32][]byte{}}

// migratedWorkspace returns the encrypted file that the real migrations produce.
// Every test gets its own copy, so each version is migrated only once per package.
func migratedWorkspace(t testing.TB, key []byte, version uint32) []byte {
	t.Helper()
	migratedWorkspaces.Lock()
	defer migratedWorkspaces.Unlock()
	if file, ok := migratedWorkspaces.files[version]; ok {
		return file
	}
	path := filepath.Join(t.TempDir(), "workspace.db")
	if _, err := sqlcipher.MigrateWorkspace(context.Background(), path, key, version); err != nil {
		t.Fatalf("migrate encrypted workspace: %v", err)
	}
	if log, err := os.Stat(path + "-wal"); err == nil && log.Size() > 0 {
		t.Fatal("migrated workspace still has changes outside its main file")
	}
	file, err := os.ReadFile(path)
	if err != nil {
		t.Fatalf("read migrated workspace: %v", err)
	}
	migratedWorkspaces.files[version] = file
	return file
}
