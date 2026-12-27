package purchases

import (
	"context"
	"database/sql"
)

// purchaseReportingOwnerProof records that every modern purchase family passed
// its whole-organisation owner and reference guard when this connection had
// made exactly this many row changes.
//
// Those guards read the organisation's complete books, and a capture replays
// several of them for every purchase. A replay still carries its full guard, but
// SQLite evaluates it only when the connection's change counter has moved since
// the proof. The comparison runs inside the guarded statement itself, so a write
// made between two reads of one capture is rejected exactly as before.
//
// The counter does not move back on ROLLBACK TO, and other connections cannot
// change a transaction's snapshot. A proof therefore belongs to one read-only
// capture in one transaction and must never outlive it.
type purchaseReportingOwnerProof struct{ changes int64 }

const purchaseOwnersReplayed = purchaseOwnersAttribution

// proveReportingOwners returns nil when the books do not pass. Each replay then
// evaluates its own guard and fails at the same read, with the same error.
func (r *Repository) proveReportingOwners(ctx context.Context, organisationID string) *purchaseReportingOwnerProof {
	guard := purchaseReportingOwnerGuardForSet(organisationID, purchaseOwnersReplayed)
	rows, err := r.executor.QueryContext(ctx, guard.cte()+
		`/* BAS purchase owner proof */ SELECT invalid_owner,total_changes() FROM purchase_owner_guard`, guard.args...)
	if err != nil {
		return nil
	}
	var invalid int64
	var changes sql.NullInt64
	if (purchaseRevisionRow{rows: rows}).Scan(&invalid, &changes) != nil || invalid != 0 || !changes.Valid {
		return nil
	}
	return &purchaseReportingOwnerProof{changes: changes.Int64}
}

// replaySQL renders one guarded replay read. Only guards made up entirely of
// proved families may use the proof; row-specific guards always run.
func (r *Repository) replaySQL(query postingReportingQuery) (string, []any) {
	query.ownerGuard = r.provedOwnerGuard(query.ownerGuard, query.owners)
	return postingReportingReadSQL(query)
}

func (r *Repository) provedOwnerGuard(guard *postingReportingOwnerGuard, owners purchaseReportingOwnerSet) *postingReportingOwnerGuard {
	if r.reportingOwnerProof == nil || guard == nil || owners == 0 || owners&^purchaseOwnersReplayed != 0 {
		return guard
	}
	return &postingReportingOwnerGuard{
		invalid: "CASE WHEN total_changes()=? THEN 0 ELSE (" + guard.invalid + ") END",
		args:    append([]any{r.reportingOwnerProof.changes}, guard.args...),
	}
}
