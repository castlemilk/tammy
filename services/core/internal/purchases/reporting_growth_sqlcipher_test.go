//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package purchases_test

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"testing"

	"github.com/tammyapp/tammy/services/core/internal/app"
	tammyv1 "github.com/tammyapp/tammy/services/core/internal/gen/tammy/v1"
	"github.com/tammyapp/tammy/services/core/internal/purchases"
	"github.com/tammyapp/tammy/services/core/internal/testkit"
)

// basWorkProbe counts the statements a BAS capture runs and separates the
// whole-books checks it proves once from the ones a replay would run again.
type basWorkProbe struct {
	app.CommandSQLExecutor
	statements, proofs, proved int
	unproved                   []string
	beforeReplay               func(replay int)
	replays                    int
	journalBodies              map[string][]any
}

func (probe *basWorkProbe) QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error) {
	probe.statements++
	if strings.Contains(query, "/* BAS purchase owner proof */") {
		probe.proofs++
	}
	if strings.HasPrefix(query, "/* tax fact reporting journal ") {
		if probe.journalBodies == nil {
			probe.journalBodies = map[string][]any{}
		}
		probe.journalBodies[query] = args
	}
	const marker = "/* BAS purchase owner body "
	if at := strings.Index(query, marker); at >= 0 {
		name, _, _ := strings.Cut(query[at+len(marker):], " */")
		if strings.HasSuffix(name, " replay") && name != "control account IDs replay" {
			probe.replays++
			if probe.beforeReplay != nil {
				probe.beforeReplay(probe.replays)
			}
			if strings.Contains(query, "CASE WHEN total_changes()=? THEN 0 ELSE") {
				probe.proved++
			} else {
				probe.unproved = append(probe.unproved, name)
			}
		}
	}
	return probe.CommandSQLExecutor.QueryContext(ctx, query, args...)
}

func TestBASCaptureWorkPerPurchaseDoesNotGrowWithTheBooks(t *testing.T) {
	ctx := context.Background()
	workspace := testkit.NewEncryptedWorkspaceAtVersion(t, 13)
	tx, err := workspace.Database.BeginEncryptedTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	f := newPostingFixture(t, tx, tammyv1.GstBasis_GST_BASIS_CASH)
	posted := 0
	postUntil := func(count int) {
		for ; posted < count; posted++ {
			postReportingPurchase(t, f, fmt.Sprintf("BAS-GROWTH-%d", posted), postDate(10), 10000, 1000)
		}
	}
	capture := func() *basWorkProbe {
		t.Helper()
		probe := &basWorkProbe{CommandSQLExecutor: tx}
		result, err := f.repo(probe).CaptureCoverageForBAS(ctx, postingOrg)
		if err != nil || len(result.Postings) != posted {
			t.Fatalf("capture %d purchases: %v", posted, err)
		}
		if probe.proofs != 1 || probe.proved == 0 || len(probe.unproved) != 0 {
			t.Fatalf("%d purchases: %d proofs, %d proved replays, whole-books checks repeated by %v", posted, probe.proofs, probe.proved, probe.unproved)
		}
		return probe
	}
	postUntil(2)
	two := capture()
	postUntil(3)
	three := capture()
	postUntil(12)
	twelve := capture()
	each := three.statements - two.statements
	if each <= 0 || twelve.statements != two.statements+10*each {
		t.Fatalf("statements for 2, 3 and 12 purchases: %d, %d, %d", two.statements, three.statements, twelve.statements)
	}
	if len(twelve.journalBodies) != 2 {
		t.Fatalf("captured %d journal body reads, want the header and the lines", len(twelve.journalBodies))
	}
	for query, args := range twelve.journalBodies {
		assertReadsJournalsByIndex(t, tx, query, args)
	}
	// One posted, unpaid purchase: raise this only for a check that is new, not
	// for one that repeats an earlier read of the same retained rows.
	if each > 60 {
		t.Fatalf("each purchase costs %d statements", each)
	}
}

func TestBASCaptureRechecksTheBooksAfterAnyLaterChange(t *testing.T) {
	ctx := context.Background()
	workspace := testkit.NewEncryptedWorkspaceAtVersion(t, 13)
	tx, err := workspace.Database.BeginEncryptedTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	f := newPostingFixture(t, tx, tammyv1.GstBasis_GST_BASIS_CASH)
	first := postReportingPurchase(t, f, "BAS-RECHECK-1", postDate(10), 10000, 1000)
	postReportingPurchase(t, f, "BAS-RECHECK-2", postDate(11), 20000, 2000)
	count := &basWorkProbe{CommandSQLExecutor: tx}
	if _, err := f.repo(count).CaptureCoverageForBAS(ctx, postingOrg); err != nil || count.replays < 8 {
		t.Fatalf("clean capture made %d replays: %v", count.replays, err)
	}
	if _, err := tx.ExecContext(ctx, `DROP TRIGGER purchase_tax_evidence_v1_no_update`); err != nil {
		t.Fatal(err)
	}
	// Damage evidence the capture has already replayed, just before its last
	// few replays: only a repeated whole-books check can still see it.
	var evidenceID string
	if err := tx.QueryRowContext(ctx, `SELECT id FROM purchase_tax_evidence_v1 WHERE posting_id=?`, first.Posting.Id).Scan(&evidenceID); err != nil {
		t.Fatal(err)
	}
	damaged := false
	probe := &basWorkProbe{CommandSQLExecutor: tx, beforeReplay: func(replay int) {
		if replay != count.replays-4 {
			return
		}
		for _, statement := range []string{`PRAGMA ignore_check_constraints=ON`,
			`UPDATE purchase_tax_evidence_v1 SET accounting_version=0 WHERE id='` + evidenceID + `'`,
			`PRAGMA ignore_check_constraints=OFF`} {
			if _, err := tx.ExecContext(ctx, statement); err != nil {
				t.Fatal(err)
			}
		}
		damaged = true
	}}
	capture, err := f.repo(probe).CaptureCoverageForBAS(ctx, postingOrg)
	if !damaged || capture != nil || !errors.Is(err, purchases.ErrRepository) || probe.replays >= count.replays {
		t.Fatalf("damage after the proof: applied=%t capture=%t replays=%d of %d error=%v", damaged, capture != nil, probe.replays, count.replays, err)
	}
}

func assertReadsJournalsByIndex(t *testing.T, tx app.CommandSQLExecutor, query string, args []any) {
	t.Helper()
	rows, err := tx.QueryContext(context.Background(), "EXPLAIN QUERY PLAN "+query, args...)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	searches := 0
	for rows.Next() {
		var id, parent, unused int
		var step string
		if err := rows.Scan(&id, &parent, &unused, &step); err != nil {
			t.Fatal(err)
		}
		if step == "SCAN j" || step == "SCAN line" {
			t.Fatalf("one journal is read by scanning every journal: %s", step)
		}
		if strings.HasPrefix(step, "SEARCH j ") || strings.HasPrefix(step, "SEARCH line ") {
			searches++
		}
	}
	if err := rows.Err(); err != nil || searches < 3 {
		t.Fatalf("journal body used %d index searches: %v", searches, err)
	}
}
