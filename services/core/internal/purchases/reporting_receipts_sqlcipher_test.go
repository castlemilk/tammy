//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package purchases_test

import (
	"bytes"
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

const (
	purchaseReceiptTestFileLimit  = 10 * 1024 * 1024
	purchaseReceiptTestTotalLimit = 256 * 1024 * 1024
)

// purchaseReceiptProbe counts the stored receipts that a capture returns, and
// can change the books straight after the first one.
type purchaseReceiptProbe struct {
	app.CommandSQLExecutor
	receiptReads     int
	replays          int
	afterFirstRead   func()
	afterFirstReplay func()
}

func (probe *purchaseReceiptProbe) QueryContext(ctx context.Context, query string, args ...any) (*sql.Rows, error) {
	// These reads all end in one row that the caller is still holding, so a
	// change goes in just before the next statement.
	if probe.receiptReads > 0 && probe.afterFirstRead != nil {
		change := probe.afterFirstRead
		probe.afterFirstRead = nil
		change()
	}
	if probe.replays > 0 && probe.afterFirstReplay != nil {
		change := probe.afterFirstReplay
		probe.afterFirstReplay = nil
		change()
	}
	if strings.Contains(query, "/* BAS purchase receipt */") {
		probe.receiptReads++
	}
	if purchaseReportingRootOwnerIsDocumentReplayQuery(query) {
		probe.replays++
	}
	return probe.CommandSQLExecutor.QueryContext(ctx, query, args...)
}

func newPurchaseReceiptFixture(t *testing.T) *postingFixture {
	t.Helper()
	workspace := testkit.NewEncryptedWorkspaceAtVersion(t, 13)
	tx, err := workspace.Database.BeginEncryptedTx(context.Background(), nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tx.Rollback() })
	return newPostingFixture(t, tx, tammyv1.GstBasis_GST_BASIS_CASH)
}

func TestPurchaseReceiptsDoNotUseTheBooksBudget(t *testing.T) {
	ctx := context.Background()
	f := newPurchaseReceiptFixture(t)
	posted := postReportingPurchase(t, f, "RECEIPT-PAID", postDate(10), 10000, 1000)
	if _, err := f.repo(f.executor).RecordPayment(ctx, paymentRequest(t, f, posted.Accounting.AccountingVersion, 11000, postDate(20))); err != nil {
		t.Fatal(err)
	}
	before := captureCoverage(t, f.repo(f.executor), ctx)

	// Three receipts of the largest size a document accepts, 30 MiB together.
	receipts := make(map[string][]byte)
	for index := range 3 {
		content := bytes.Repeat([]byte{byte('a' + index)}, purchaseReceiptTestFileLimit)
		document := newPurchaseReportingSupportDocument(t, f, fmt.Sprintf("LARGE-%d", index), content)
		receipts[document.Id] = content
	}
	probe := &purchaseReceiptProbe{CommandSQLExecutor: f.executor}
	capture := captureCoverage(t, f.repo(probe), ctx)
	if grown := capture.PayloadBytes - before.PayloadBytes; grown <= 0 || grown > 64*1024 {
		t.Fatalf("30 MiB of receipts charged %d bytes to the books budget", grown)
	}
	var documents int
	for _, row := range coverageRawRows(capture).Rows {
		if row.Table != "documents" {
			continue
		}
		documents++
		id := purchaseReceiptTestCell(t, row, "id").Text
		if want, ok := receipts[id]; ok {
			if cell := purchaseReceiptTestCell(t, row, "original_bytes"); cell.Kind != "BLOB" || !bytes.Equal(cell.Bytes, want) {
				t.Fatalf("receipt %s was not retained as stored", id)
			}
			delete(receipts, id)
		}
	}
	if len(receipts) != 0 || probe.receiptReads != documents {
		t.Fatalf("missing receipts=%d; %d reads for %d documents, want one each", len(receipts), probe.receiptReads, documents)
	}
}

func purchaseReceiptTestCell(t *testing.T, row purchases.PurchaseReportingRetainedRow, column string) purchases.PurchaseReportingRetainedValue {
	t.Helper()
	for index, name := range row.Columns {
		if name == column {
			return row.Values[index]
		}
	}
	t.Fatalf("%s row has no %s", row.Table, column)
	return purchases.PurchaseReportingRetainedValue{}
}

func TestPurchaseReceiptsOverTheTotalAreRefusedBeforeAnyIsRead(t *testing.T) {
	f := newPurchaseReceiptFixture(t)
	count := purchaseReceiptTestTotalLimit/purchaseReceiptTestFileLimit + 1
	for index := range count {
		newPurchaseReportingSupportDocument(t, f, fmt.Sprintf("TOTAL-%d", index), []byte(fmt.Sprintf("receipt %d", index)))
	}
	// Only the sizes matter here: nothing may read these files.
	mutatePurchaseReceiptRows(t, f, `UPDATE documents SET original_bytes=zeroblob(10485760),byte_length=10485760`)
	probe := &purchaseReceiptProbe{CommandSQLExecutor: f.executor}
	capture, err := f.repo(probe).CaptureCoverageForBAS(context.Background(), postingOrg)
	assertPurchaseCoverageBound(t, err, "receipt bytes", purchaseReceiptTestTotalLimit)
	if capture != nil || probe.receiptReads != 0 || probe.replays != 0 {
		t.Fatalf("over-limit receipts returned capture=%t after %d receipt reads and %d replays", capture != nil, probe.receiptReads, probe.replays)
	}
}

func mutatePurchaseReceiptRows(t *testing.T, f *postingFixture, query string, args ...any) {
	t.Helper()
	ctx := context.Background()
	for _, trigger := range []string{"documents_immutable_source", "documents_review_transition"} {
		if _, err := f.executor.ExecContext(ctx, `DROP TRIGGER IF EXISTS `+trigger); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := f.executor.ExecContext(ctx, query, args...); err != nil {
		t.Fatalf("change stored receipts: %v", err)
	}
}

func TestPurchaseReceiptsThatDifferFromTheirRecordAreRefused(t *testing.T) {
	for _, test := range []struct{ name, query string }{
		{"same length", `UPDATE documents SET original_bytes=zeroblob(byte_length) WHERE id=?`},
		{"shorter", `UPDATE documents SET original_bytes=x'00' WHERE id=?`},
		{"over the file limit", `UPDATE documents SET original_bytes=zeroblob(10485761) WHERE id=?`},
		{"stored as text", `UPDATE documents SET original_bytes=CAST(original_bytes AS TEXT) WHERE id=?`},
		{"hash changed", `UPDATE documents SET sha256=zeroblob(32) WHERE id=?`},
	} {
		t.Run(test.name, func(t *testing.T) {
			f := newPurchaseReceiptFixture(t)
			posted := postReportingPurchase(t, f, "RECEIPT-DAMAGED", postDate(10), 10000, 1000)
			captureCoverage(t, f.repo(f.executor), context.Background())
			mutatePurchaseBASScalar(t, f, "documents", test.query, posted.Posting.DocumentId)
			capture, err := f.repo(f.executor).CaptureCoverageForBAS(context.Background(), postingOrg)
			if capture != nil || !errors.Is(err, purchases.ErrRepository) {
				t.Fatalf("damaged receipt returned capture=%t err=%v", capture != nil, err)
			}
		})
	}
}

// A receipt is read and hashed once. Changing it afterwards, on the connection
// that is building the BAS, has to be caught all the same.
func TestPurchaseReceiptsChangedAfterTheyWereVerifiedAreRefused(t *testing.T) {
	for _, stage := range []string{"after the first receipt", "after the first replay"} {
		t.Run(stage, func(t *testing.T) {
			f := newPurchaseReceiptFixture(t)
			posted := postReportingPurchase(t, f, "RECEIPT-CHANGED", postDate(10), 10000, 1000)
			if _, err := f.repo(f.executor).RecordPayment(context.Background(),
				paymentRequest(t, f, posted.Accounting.AccountingVersion, 11000, postDate(20))); err != nil {
				t.Fatal(err)
			}
			changed := false
			change := func() {
				changed = true
				mutatePurchaseReceiptRows(t, f, `UPDATE documents SET original_bytes=zeroblob(byte_length) WHERE id=?`, posted.Posting.DocumentId)
			}
			probe := &purchaseReceiptProbe{CommandSQLExecutor: f.executor}
			if stage == "after the first receipt" {
				probe.afterFirstRead = change
			} else {
				probe.afterFirstReplay = change
			}
			capture, err := f.repo(probe).CaptureCoverageForBAS(context.Background(), postingOrg)
			if !changed || capture != nil || !errors.Is(err, purchases.ErrRepository) {
				t.Fatalf("changed=%t; capture=%t err=%v", changed, capture != nil, err)
			}
		})
	}
}
