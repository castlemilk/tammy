//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package sqlcipher

/*
#include <sqlite3.h>
*/
import "C"

import (
	"context"
	"errors"
	"strings"
)

// maximumTransactionStatements bounds the compiled SQL one transaction keeps.
const maximumTransactionStatements = 64

// transactionStatements keeps the statements a transaction has finished with,
// so running the same SQL again binds new values instead of compiling the text
// again. Every run still executes in full against the current rows. A statement
// is absent while it is in use, so nested reads of the same SQL never share one.
type transactionStatements struct {
	statements map[string]keptStatement
	uses       uint64
}

type keptStatement struct {
	statement *sqliteStmt
	lastUse   uint64
}

// reusableSQL admits row reads and writes only. Anything else can change the
// schema, a savepoint or the connection, and first discards what was compiled.
func reusableSQL(query string) bool {
	text := strings.TrimSpace(query)
	for strings.HasPrefix(text, "/*") {
		end := strings.Index(text, "*/")
		if end < 0 {
			return false
		}
		text = strings.TrimSpace(text[end+2:])
	}
	keyword := text
	if end := strings.IndexFunc(text, func(r rune) bool { return (r < 'A' || r > 'Z') && (r < 'a' || r > 'z') }); end >= 0 {
		keyword = text[:end]
	}
	switch strings.ToUpper(keyword) {
	case "SELECT", "WITH", "INSERT", "UPDATE", "DELETE":
		return true
	}
	return false
}

func (connection *sqliteConn) keepStatements() {
	connection.mu.Lock()
	defer connection.mu.Unlock()
	connection.kept = &transactionStatements{statements: make(map[string]keptStatement)}
}

// dropStatements ends reuse and releases every compiled statement, including
// the values that were bound to it.
func (connection *sqliteConn) dropStatements() {
	connection.mu.Lock()
	kept := connection.kept
	connection.kept = nil
	connection.mu.Unlock()
	kept.close()
}

func (kept *transactionStatements) close() {
	if kept == nil {
		return
	}
	for query, item := range kept.statements {
		delete(kept.statements, query)
		_ = item.statement.Close()
	}
}

func (connection *sqliteConn) takeStatement(ctx context.Context, query string) (*sqliteStmt, error) {
	reusable := reusableSQL(query)
	connection.mu.Lock()
	kept := connection.kept
	if kept != nil {
		if !reusable {
			kept.close()
		} else if item, ok := kept.statements[query]; ok && ctx.Err() == nil {
			delete(kept.statements, query)
			connection.mu.Unlock()
			return item.statement, nil
		}
	}
	connection.mu.Unlock()
	prepared, err := connection.PrepareContext(ctx, query)
	if err != nil {
		return nil, err
	}
	statement := prepared.(*sqliteStmt)
	if kept != nil && reusable {
		statement.reuseKey = query
	}
	return statement, nil
}

// returnStatement keeps a finished statement for the rest of its transaction,
// or finalizes it. A failed run is reported exactly as finalizing reports it.
func (connection *sqliteConn) returnStatement(statement *sqliteStmt) error {
	statement.mu.Lock()
	if statement.reuseKey == "" || statement.statement == nil {
		statement.mu.Unlock()
		return statement.Close()
	}
	result := C.sqlite3_reset(statement.statement)
	if result == C.SQLITE_OK {
		result = C.sqlite3_clear_bindings(statement.statement)
	}
	if result != C.SQLITE_OK {
		err := sqliteMessage(connection.database, result)
		statement.mu.Unlock()
		return errors.Join(err, statement.Close())
	}
	statement.mu.Unlock()
	connection.mu.Lock()
	kept := connection.kept
	if kept == nil {
		connection.mu.Unlock()
		return statement.Close()
	}
	if _, exists := kept.statements[statement.reuseKey]; exists {
		connection.mu.Unlock()
		return statement.Close()
	}
	var oldest *sqliteStmt
	if len(kept.statements) >= maximumTransactionStatements {
		var oldestUse uint64
		for _, item := range kept.statements {
			if oldest == nil || item.lastUse < oldestUse {
				oldest, oldestUse = item.statement, item.lastUse
			}
		}
		delete(kept.statements, oldest.reuseKey)
	}
	kept.uses++
	kept.statements[statement.reuseKey] = keptStatement{statement: statement, lastUse: kept.uses}
	connection.mu.Unlock()
	if oldest != nil {
		_ = oldest.Close()
	}
	return nil
}
