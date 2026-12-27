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
	"google.golang.org/protobuf/proto"
)

// purchaseWorkProbe counts the statements a command runs and keeps the
// duplicate lookup, so growth is measured in work done and not in seconds.
type purchaseWorkProbe struct {
	app.CommandSQLExecutor
	statements int
	lookup     string
	lookupArgs []any
}

func (probe *purchaseWorkProbe) QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error) {
	probe.statements++
	if strings.Contains(query, "normalized_supplier=? AND normalized_invoice=?\nORDER BY") {
		probe.lookup, probe.lookupArgs = query, args
	}
	return probe.CommandSQLExecutor.QueryContext(ctx, query, args...)
}

func (probe *purchaseWorkProbe) ExecContext(ctx context.Context, query string, args ...any) (sql.Result, error) {
	probe.statements++
	return probe.CommandSQLExecutor.ExecContext(ctx, query, args...)
}

func TestPurchasePostingWorkDoesNotGrowWithTheBooks(t *testing.T) {
	ctx := context.Background()
	workspace := testkit.NewEncryptedWorkspaceAtVersion(t, 13)
	tx, err := workspace.Database.BeginEncryptedTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	f := newPostingFixture(t, tx, tammyv1.GstBasis_GST_BASIS_CASH)
	posted := 0
	measure := func() (open, post int) {
		t.Helper()
		f.addDocument("Growth supplier", fmt.Sprintf("GROWTH-%d", posted), 10000, 1000)
		probe := &purchaseWorkProbe{CommandSQLExecutor: tx}
		if state, err := f.repo(probe).Get(ctx, postingOrg, f.document.Id); err != nil || state.Posted {
			t.Fatalf("open unposted purchase: %v %v", state, err)
		}
		open, probe.statements = probe.statements, 0
		if _, err := f.repo(probe).PostReviewed(ctx, f.request); err != nil {
			t.Fatal(err)
		}
		posted++
		if probe.lookup == "" {
			t.Fatal("posting did not look for duplicates")
		}
		rows, err := tx.QueryContext(ctx, "EXPLAIN QUERY PLAN "+probe.lookup, probe.lookupArgs...)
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
			if strings.Contains(step, "SCAN") {
				t.Fatalf("duplicate lookup reads every row: %s", step)
			}
			if strings.HasPrefix(step, "SEARCH") {
				searches++
			}
		}
		if err := rows.Err(); err != nil || searches != 4 {
			t.Fatalf("duplicate lookup used %d index searches, want 4: %v", searches, err)
		}
		return open, post + probe.statements
	}
	openFirst, postFirst := measure()
	for posted < 30 {
		postReportingPurchase(t, f, fmt.Sprintf("GROWTH-%d", posted), postDate(10), 10000, 1000)
		posted++
	}
	openLater, postLater := measure()
	if openLater != openFirst || postLater != postFirst {
		t.Fatalf("work grew with the books: open %d to %d statements, post %d to %d", openFirst, openLater, postFirst, postLater)
	}
}

func TestPurchaseDuplicateMatchesAreCompleteOrderedAndBounded(t *testing.T) {
	ctx := context.Background()
	workspace := testkit.NewEncryptedWorkspaceAtVersion(t, 13)
	tx, err := workspace.Database.BeginEncryptedTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	f := newPostingFixture(t, tx, tammyv1.GstBasis_GST_BASIS_CASH)
	// Same supplier or same invoice number alone is not a match.
	for _, other := range [][2]string{{"Café Supplies", "INV-2"}, {"Other Supplies", "INV-1"}} {
		f.addDocument(other[0], other[1], 10000, 1000)
		if _, err := f.repo(tx).PostReviewed(ctx, f.request); err != nil {
			t.Fatal(err)
		}
	}
	f.addDocument("Café Supplies", "INV-1", 10000, 1000)
	first, err := f.repo(tx).PostReviewed(ctx, f.request)
	if err != nil {
		t.Fatal(err)
	}
	// Differently written, with another date and amount, but the same identity.
	f.date = postDate(11)
	f.addDocument("CAFE\u0301  supplies", "ｉｎｖ－１", 20000, 2000)
	if _, err := f.repo(tx).PostReviewed(ctx, f.request); !errors.Is(err, purchases.ErrInvalidDuplicateReview) {
		t.Fatalf("equivalent identity was not matched: %v", err)
	}
	f.request.DuplicateReview = &tammyv1.PurchaseDuplicateReview{Decision: tammyv1.PurchaseDuplicateDecision_PURCHASE_DUPLICATE_DECISION_DISTINCT_TRANSACTION, MatchedPostingId: proto.String(first.Posting.Id), Reason: "Separate delivery with a reused invoice number"}
	second, err := f.repo(tx).PostReviewed(ctx, f.request)
	if err != nil {
		t.Fatal(err)
	}
	if refs := second.Posting.DuplicateCandidates; len(refs) != 1 || refs[0].Id != first.Posting.Id {
		t.Fatalf("retained duplicate provenance=%v", refs)
	}
	f.addDocument("café supplies", "inv-1", 30000, 3000)
	matches, err := f.repo(tx).DuplicateMatches(ctx, postingOrg, f.document.Id)
	if err != nil {
		t.Fatal(err)
	}
	if len(matches) != 2 || matches[0].Posting.Id != first.Posting.Id || matches[1].Posting.Id != second.Posting.Id {
		t.Fatalf("matches=%v, want both postings in id order", matches)
	}
	// A posted document matches itself through its id and content, once.
	matches, err = f.repo(tx).DuplicateMatches(ctx, postingOrg, first.Posting.DocumentId)
	if err != nil || len(matches) != 2 || matches[0].Posting.Id != first.Posting.Id {
		t.Fatalf("own posting matches=%v error=%v", matches, err)
	}
	// A match whose retained facts no longer agree with its keys stops the review.
	if _, err := tx.ExecContext(ctx, `DROP TRIGGER purchase_postings_v1_no_update`); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.ExecContext(ctx, `UPDATE purchase_postings_v1 SET supplier_name='Changed' WHERE id=?`, first.Posting.Id); err != nil {
		t.Fatal(err)
	}
	if matches, err := f.repo(tx).DuplicateMatches(ctx, postingOrg, f.document.Id); !errors.Is(err, purchases.ErrRepository) || matches != nil {
		t.Fatalf("corrupt match accepted: %v %v", matches, err)
	}
}
