package purchases

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"errors"
	"strconv"
	"strings"

	"github.com/tammyapp/tammy/services/core/internal/documents"
	tammyv1 "github.com/tammyapp/tammy/services/core/internal/gen/tammy/v1"
	"google.golang.org/protobuf/proto"
)

func purchaseReportingOwnedDocumentGuard(organisationID, documentID string) *postingReportingOwnerGuard {
	return &postingReportingOwnerGuard{
		invalid: `NOT EXISTS(SELECT 1 FROM documents AS owned_document
		WHERE owned_document.id=? AND typeof(owned_document.organisation_id)='text'
		AND owned_document.organisation_id=?)`,
		args: []any{documentID, organisationID},
	}
}

// Reporting replays the mature document decoder without first calling the
// ordinary unscoped document Get, which itself selects extracted_text.
//
// Once a capture has verified a stored receipt, its original bytes are selected
// again only if the connection has changed a row since. The comparison runs
// inside the same statement, so a later write is hashed and rejected as before.
func (r *Repository) reportingDocument(ctx context.Context, organisationID, documentID string) (*tammyv1.Document, error) {
	query := postingReportingQuery{
		table: "document replay", alias: "d",
		columns: strings.Fields("id organisation_id version status source_display_name mime_type byte_length sha256 extracted_text supplier_name invoice_number document_date subtotal_minor gst_minor total_minor created_at reviewed_at original_bytes"),
		from:    "documents AS d", where: "d.id=? AND d.organisation_id=?",
		args: []any{documentID, organisationID}, orderBy: "d.id",
		ownerGuard: purchaseReportingRootOwnerGuard(organisationID, false), owners: purchaseOwnerPosting,
		rowGuard: purchaseReportingOwnedDocumentGuard(organisationID, documentID),
	}
	receipt, verified := r.reportingReceipts[documentID]
	if receipt.document != nil {
		unchanged, err := r.receiptUnchanged(ctx, query, receipt)
		if err != nil {
			return nil, err
		}
		if unchanged {
			return proto.Clone(receipt.document).(*tammyv1.Document), nil
		}
	}
	if verified {
		// A subquery, because SQLite reads every plain column of an ordered row
		// before it evaluates the comparison.
		query.receiptColumn = "original_bytes"
		query.receiptSQL = "CASE WHEN total_changes()=" + strconv.FormatInt(receipt.changes, 10) +
			" THEN NULL ELSE (SELECT receipt.original_bytes FROM documents AS receipt WHERE receipt.id=d.id) END"
	}
	sqlText, args := r.replaySQL(query)
	rows, err := r.executor.QueryContext(ctx, sqlText, args...)
	if err != nil {
		return nil, errors.Join(ErrRepository, ctx.Err())
	}
	row := &purchaseReportingDocumentRow{rows: rows}
	document, err := documents.ScanRetainedDocument(row)
	if err != nil {
		return nil, errors.Join(ErrRepository, ctx.Err())
	}
	if !verified || row.originalBytes != nil {
		receipt.digest, receipt.length = sha256.Sum256(row.originalBytes), int64(len(row.originalBytes))
	}
	if !bytes.Equal(receipt.digest[:], document.Sha256) || uint64(receipt.length) != document.ByteLength {
		return nil, ErrRepository
	}
	if verified && row.originalBytes == nil {
		receipt.document = proto.Clone(document).(*tammyv1.Document)
		r.reportingReceipts[documentID] = receipt
	}
	return document, nil
}

// receiptUnchanged runs the replay's own guards and reports whether the
// connection has changed no row since the document was read. SQLite has to walk
// past a receipt to reach the columns stored after it, so reading those again
// for every check of one purchase costs as much as reading the receipt.
func (r *Repository) receiptUnchanged(ctx context.Context, query postingReportingQuery, receipt purchaseReceiptVerified) (bool, error) {
	guard := purchaseReportingCombineOwnerGuards(r.provedOwnerGuard(query.ownerGuard, query.owners), query.rowGuard)
	rows, err := r.executor.QueryContext(ctx, guard.cte()+`/* BAS purchase owner body document replay */
		SELECT invalid_owner,total_changes() FROM purchase_owner_guard`, guard.args...)
	if err != nil {
		return false, errors.Join(ErrRepository, ctx.Err())
	}
	var invalidOwner, changes int64
	if err := (purchaseRevisionRow{rows: rows}).Scan(&invalidOwner, &changes); err != nil || invalidOwner != 0 {
		return false, errors.Join(ErrRepository, ctx.Err())
	}
	return changes == receipt.changes, nil
}

type purchaseReportingDocumentRow struct {
	rows          *sql.Rows
	originalBytes []byte
}

// Consume the owner sentinel and original bytes around the decoder's 17
// destinations in one scan; the guarded SQL masks all 18 payload cells.
func (row *purchaseReportingDocumentRow) Scan(destinations ...any) error {
	var invalidOwner int64
	values := append([]any{&invalidOwner}, destinations...)
	values = append(values, &row.originalBytes)
	if err := (purchaseRevisionRow{rows: row.rows}).Scan(values...); err != nil || invalidOwner != 0 {
		return ErrRepository
	}
	return nil
}

func purchaseReportingPostingReplayQuery(organisationID, documentID string) postingReportingQuery {
	return postingReportingQuery{
		table: "posting replay", alias: "p",
		columns: []string{"posting_proto", "source_hash", "reviewed_source_proto", "reviewed_snapshot_hash"},
		from:    "purchase_postings_v1 AS p", where: "p.organisation_id=? AND p.document_id=?",
		args: []any{organisationID, documentID}, orderBy: "p.id",
		ownerGuard: purchaseReportingRootOwnerGuard(organisationID, false), owners: purchaseOwnerPosting,
		rowGuard: purchaseReportingOwnedDocumentGuard(organisationID, documentID),
	}
}
