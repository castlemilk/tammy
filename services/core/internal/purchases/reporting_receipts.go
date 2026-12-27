package purchases

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"strconv"

	"github.com/tammyapp/tammy/services/core/internal/app"
	tammyv1 "github.com/tammyapp/tammy/services/core/internal/gen/tammy/v1"
)

const (
	// maximumPurchaseReceiptBytes bounds the receipt files one capture holds.
	// They have their own budget because a few of them outweigh every other
	// retained row, and because they are kept once, not copied into decoded
	// messages like the rest.
	maximumPurchaseReceiptBytes = int64(256 * 1024 * 1024)

	// maximumPurchaseReceiptFileBytes is the largest file documents accepts.
	maximumPurchaseReceiptFileBytes = int64(10 * 1024 * 1024)
)

// purchaseReceiptVerified is the result of hashing one stored receipt, with the
// connection's change counter in the statement that read it. document is the
// decoded row, once it has been read at that same count.
type purchaseReceiptVerified struct {
	digest   [sha256.Size]byte
	length   int64
	changes  int64
	document *tammyv1.Document
}

// purchaseReceiptPayloadSQL charges a stored receipt to its own budget instead
// of the capture's. A cell that could not be a receipt is charged in full.
func purchaseReceiptPayloadSQL(column string) string {
	return "CASE WHEN typeof(" + column + ")='blob' AND length(" + column + ")<=" +
		strconv.FormatInt(maximumPurchaseReceiptFileBytes, 10) +
		" THEN 0 ELSE coalesce(length(CAST(" + column + " AS BLOB)),0) END"
}

// preflightPurchaseReceipts checks the total size of an organisation's stored
// receipts before the first one is read.
func preflightPurchaseReceipts(ctx context.Context, executor app.CommandSQLExecutor, organisationID string) error {
	total, err := purchaseReportingOwnerCount(ctx, executor, purchaseReportingRootOwnerGuard(organisationID, true),
		`SELECT coalesce(sum(length(original_bytes)),0) FROM documents WHERE organisation_id=?`, organisationID)
	if err != nil {
		return err
	}
	if total > maximumPurchaseReceiptBytes {
		return &SourceBoundError{Resource: "receipt bytes", Limit: maximumPurchaseReceiptBytes}
	}
	return nil
}

// loadReceipts fills in the receipt files that the documents query left out.
// SQLite would otherwise hold every file of a batch in memory at once while it
// orders the rows, on top of the copies returned. Each file is checked against
// its row before it is kept.
func (r *Repository) loadReceipts(ctx context.Context, organisationID string, rows []PurchaseReportingRetainedRow, column int) error {
	for index := range rows {
		row := rows[index]
		id := postingReportingString(row, "id")
		digest, digestOK := postingReportingBytes(row, "sha256")
		length, lengthOK := purchaseCoverageInteger(row, "byte_length")
		if id == "" || !digestOK || !lengthOK {
			return ErrRepository
		}
		content, changes, err := r.readReceipt(ctx, organisationID, id)
		if err != nil {
			return err
		}
		verified := purchaseReceiptVerified{digest: sha256.Sum256(content), length: int64(len(content)), changes: changes}
		if !bytes.Equal(verified.digest[:], digest) || verified.length != length {
			return ErrRepository
		}
		row.Values[column] = PurchaseReportingRetainedValue{Kind: "BLOB", Bytes: content}
		r.reportingReceipts[id] = verified
	}
	return nil
}

func (r *Repository) readReceipt(ctx context.Context, organisationID, documentID string) ([]byte, int64, error) {
	guard := purchaseReportingCombineOwnerGuards(
		r.provedOwnerGuard(purchaseReportingRootOwnerGuard(organisationID, false), purchaseOwnerPosting),
		purchaseReportingOwnedDocumentGuard(organisationID, documentID))
	rows, err := r.executor.QueryContext(ctx, guard.cte()+`/* BAS purchase receipt */
		SELECT owner_guard.invalid_owner,total_changes(),receipt.original_bytes
		FROM purchase_owner_guard AS owner_guard LEFT JOIN documents AS receipt
		ON owner_guard.invalid_owner=0 AND receipt.id=? AND receipt.organisation_id=?
		AND typeof(receipt.original_bytes)='blob' AND length(receipt.original_bytes)<=?`,
		append(append([]any(nil), guard.args...), documentID, organisationID, maximumPurchaseReceiptFileBytes)...)
	if err != nil {
		return nil, 0, errors.Join(ErrRepository, err, ctx.Err())
	}
	var invalidOwner, changes int64
	var content []byte
	if err := (purchaseRevisionRow{rows: rows}).Scan(&invalidOwner, &changes, &content); err != nil || invalidOwner != 0 || content == nil {
		return nil, 0, errors.Join(ErrRepository, err, ctx.Err())
	}
	return content, changes, ctx.Err()
}
