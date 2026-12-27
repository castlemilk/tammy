//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package sqlcipher

import (
	"context"
	"database/sql"
	"fmt"
	"path/filepath"
	"strings"
	"testing"
)

func openStatementConnection(t *testing.T) (*sql.Conn, func() *sqliteConn) {
	t.Helper()
	database, err := Open(context.Background(), filepath.Join(t.TempDir(), "statements.db"), testKey(0x24))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = database.Close() })
	connection, err := database.DB.Conn(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = connection.Close() })
	return connection, func() (result *sqliteConn) {
		t.Helper()
		if err := connection.Raw(func(raw any) error { result = raw.(*sqliteConn); return nil }); err != nil {
			t.Fatal(err)
		}
		return result
	}
}

func TestTransactionKeepsFinishedStatementsOnlyUntilItEnds(t *testing.T) {
	ctx := context.Background()
	connection, raw := openStatementConnection(t)
	if _, err := connection.ExecContext(ctx, `CREATE TABLE item(id INTEGER PRIMARY KEY, name TEXT)`); err != nil {
		t.Fatal(err)
	}
	if raw().kept != nil {
		t.Fatal("statements are kept outside a transaction")
	}
	const insert, read = `INSERT INTO item(id,name) VALUES (?,?)`, `/* named read */ SELECT name FROM item WHERE id=?`
	for _, commit := range []bool{true, false} {
		tx, err := connection.BeginTx(ctx, &sql.TxOptions{Isolation: sql.LevelSerializable})
		if err != nil {
			t.Fatal(err)
		}
		base := map[bool]int{true: 0, false: 100}[commit]
		for id := base; id < base+3; id++ {
			if _, err := tx.ExecContext(ctx, insert, id, fmt.Sprintf("name-%d", id)); err != nil {
				t.Fatal(err)
			}
			// Each read sees the row just written, through its own values.
			var name string
			if err := tx.QueryRowContext(ctx, read, id).Scan(&name); err != nil || name != fmt.Sprintf("name-%d", id) {
				t.Fatalf("reused read=%q error=%v", name, err)
			}
			if err := tx.QueryRowContext(ctx, read, id+1).Scan(&name); err != sql.ErrNoRows {
				t.Fatalf("read before its row exists: %q %v", name, err)
			}
		}
		if kept := raw().kept; len(kept.statements) != 2 || kept.statements[insert].statement == nil || kept.statements[read].statement == nil {
			t.Fatalf("kept=%v, want the one insert and the one read", kept.statements)
		}
		if commit {
			err = tx.Commit()
		} else {
			err = tx.Rollback()
		}
		if err != nil || raw().kept != nil {
			t.Fatalf("statements outlived their transaction: %v %v", raw().kept, err)
		}
	}
	var rows int
	if err := connection.QueryRowContext(ctx, `SELECT count(*) FROM item`).Scan(&rows); err != nil || rows != 3 {
		t.Fatalf("rows=%d error=%v", rows, err)
	}
}

func TestTransactionNeverSharesAStatementBetweenOpenReads(t *testing.T) {
	ctx := context.Background()
	connection, _ := openStatementConnection(t)
	tx, err := connection.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	const read = `WITH RECURSIVE n(value) AS (SELECT ? UNION ALL SELECT value+1 FROM n WHERE value<?) SELECT value FROM n`
	var walk func(from, to int) int
	walk = func(from, to int) int {
		rows, err := tx.QueryContext(ctx, read, from, to)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		total, want := 0, from
		for rows.Next() {
			var value int
			if err := rows.Scan(&value); err != nil || value != want {
				t.Fatalf("outer read moved to %d, want %d: %v", value, want, err)
			}
			want++
			total += value
			if value < to {
				total += walk(value+1, to)
			}
		}
		if rows.Err() != nil || want != to+1 {
			t.Fatalf("read stopped at %d of %d: %v", want, to, rows.Err())
		}
		return total
	}
	first := walk(1, 6)
	if again := walk(1, 6); again != first {
		t.Fatalf("nested reads returned %d then %d", first, again)
	}
}

func TestTransactionRecompilesAfterSchemaChangesAndReportsFailures(t *testing.T) {
	ctx := context.Background()
	connection, raw := openStatementConnection(t)
	tx, err := connection.BeginTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	exec := func(query string, args ...any) {
		t.Helper()
		if _, err := tx.ExecContext(ctx, query, args...); err != nil {
			t.Fatal(err)
		}
	}
	columns := func() int {
		t.Helper()
		rows, err := tx.QueryContext(ctx, `SELECT * FROM item`)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		names, err := rows.Columns()
		if err != nil || !rows.Next() || rows.Close() != nil {
			t.Fatal("read retained row", err)
		}
		return len(names)
	}
	exec(`CREATE TABLE item(id INTEGER PRIMARY KEY CHECK(id>0))`)
	exec(`INSERT INTO item(id) VALUES (?)`, 1)
	if got := columns(); got != 1 {
		t.Fatalf("columns=%d, want 1", got)
	}
	exec(`ALTER TABLE item ADD COLUMN note TEXT`)
	if len(raw().kept.statements) != 0 {
		t.Fatal("statements compiled before the schema change were kept")
	}
	if got := columns(); got != 2 {
		t.Fatalf("columns=%d after the schema change, want 2", got)
	}
	for attempt := 0; attempt < 2; attempt++ {
		if _, err := tx.ExecContext(ctx, `INSERT INTO item(id) VALUES (?)`, -1); err == nil || !strings.Contains(err.Error(), "CHECK constraint failed") {
			t.Fatalf("attempt %d lost the constraint failure: %v", attempt, err)
		}
	}
	exec(`INSERT INTO item(id) VALUES (?)`, 2)
	exec(`DROP TABLE item`)
	if _, err := tx.ExecContext(ctx, `INSERT INTO item(id) VALUES (?)`, 3); err == nil {
		t.Fatal("a dropped table still accepted a row")
	}
	for index := 0; index < 3*maximumTransactionStatements; index++ {
		if err := tx.QueryRowContext(ctx, fmt.Sprintf("SELECT %d", index)).Scan(new(int)); err != nil {
			t.Fatal(err)
		}
	}
	if kept := len(raw().kept.statements); kept != maximumTransactionStatements {
		t.Fatalf("kept %d statements, want at most %d", kept, maximumTransactionStatements)
	}
}

func TestReusableSQLAdmitsRowStatementsOnly(t *testing.T) {
	for query, want := range map[string]bool{
		"SELECT 1": true, "\n\twith a as (select 1) select * from a": true, "/* why */ /* what */ SELECT 1": true,
		"INSERT INTO a VALUES (1)": true, "UPDATE a SET b=1": true, "DELETE FROM a": true,
		"PRAGMA foreign_keys=ON": false, "SAVEPOINT a": false, "ROLLBACK TO a": false, "RELEASE a": false,
		"CREATE TABLE a(b)": false, "DROP TRIGGER a": false, "ALTER TABLE a ADD b": false, "COMMIT": false,
		"VACUUM": false, "/* open": false, "": false, "-- note\nSELECT 1": false,
	} {
		if got := reusableSQL(query); got != want {
			t.Errorf("reusableSQL(%q)=%t, want %t", query, got, want)
		}
	}
}
