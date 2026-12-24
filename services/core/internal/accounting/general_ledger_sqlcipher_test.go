//go:build tammy_sqlcipher && cgo && ((darwin && arm64) || (windows && amd64))

package accounting_test

import (
	"context"
	"errors"
	"fmt"
	"slices"
	"testing"
	"time"

	"github.com/tammyapp/tammy/services/core/internal/accounting"
	tammyv1 "github.com/tammyapp/tammy/services/core/internal/gen/tammy/v1"
	"github.com/tammyapp/tammy/services/core/internal/organisations"
	"github.com/tammyapp/tammy/services/core/internal/storage/sqlcipher"
	"github.com/tammyapp/tammy/services/core/internal/testkit"
	"google.golang.org/protobuf/proto"
)

func TestGeneralLedgerAppliesAccountFilterBeforeLimit(t *testing.T) {
	ctx := context.Background()
	workspace := testkit.NewEncryptedWorkspaceAtVersion(t, 12)
	tx, err := workspace.Database.BeginEncryptedTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	now := time.Date(2026, 8, 10, 12, 0, 0, 0, time.UTC)
	organisationRepo, _ := organisations.NewRepository(tx)
	if err := organisationRepo.Create(ctx, accountTestOrganisation(), now); err != nil {
		t.Fatal(err)
	}
	accounts := []*tammyv1.Account{
		postingRepositoryAccount("018f0000-0000-7000-8000-000000000401", "1001", "Operating bank", "balance_sheet.cash"),
		postingRepositoryAccount("018f0000-0000-7000-8000-000000000402", "5001", "Clearing account", "balance_sheet.current_asset"),
	}
	accountsRepo, _ := accounting.NewAccountRepository(tx)
	for _, account := range accounts {
		if err := accountsRepo.Create(ctx, account, now); err != nil {
			t.Fatal(err)
		}
	}
	repo, _ := accounting.NewJournalRepository(tx)
	var journals []*tammyv1.Journal
	for i := range 3 {
		revision, err := repo.ReserveFinancialRevision(ctx, nil, now)
		if err != nil {
			t.Fatal(err)
		}
		journal := repositoryJournal(accounts, revision, now)
		journal.Id = fmt.Sprintf("018f0000-0000-7000-8000-%012x", 0x410+i*16)
		// Two journals on the same day, with a deliberately late-inserted earlier date.
		journal.PostingDate.Day = []int32{10, 10, 9}[i]
		for n, line := range journal.Lines {
			line.JournalId = journal.Id
			line.Id = fmt.Sprintf("018f0000-0000-7000-8000-%012x", 0x411+i*16+n)
		}
		flows := map[string][]accounting.CashFlowComponent{
			journal.Lines[0].Id: {{Category: accounting.CashFlowOperating, AmountMinor: 31900}},
			journal.Lines[1].Id: {{Category: accounting.CashFlowNoncash, AmountMinor: -31900}},
		}
		if err := repo.Post(ctx, journal, "MANUAL", journal.Id, 1, nil, flows, now); err != nil {
			t.Fatal(err)
		}
		journals = append(journals, journal)
	}
	if err := tx.Commit(); err != nil {
		t.Fatal(err)
	}
	if err := workspace.Database.Close(); err != nil {
		t.Fatal(err)
	}
	reopened, err := sqlcipher.Open(ctx, workspace.Path, workspace.Key)
	if err != nil {
		t.Fatal(err)
	}
	defer reopened.Close()
	read, err := reopened.BeginEncryptedTx(ctx, nil)
	if err != nil {
		t.Fatal(err)
	}
	defer read.Rollback()
	repo, _ = accounting.NewJournalRepository(read)

	selected := []string{accounts[1].Id}
	entries, err := repo.GeneralLedger(ctx, accountTestOrganisationID, selected, "2026-08-09", "2026-08-10", 3)
	if err != nil || len(entries) != 3 {
		t.Fatalf("selected account returned %d entries, %v; want 3", len(entries), err)
	}
	for i, want := range []*tammyv1.Journal{journals[2], journals[0], journals[1]} {
		entry := entries[i]
		source, err := repo.Get(ctx, entry.GetJournal().GetId())
		if err != nil || source.Id != want.Id || entry.Journal.Type != "journal" ||
			entry.Journal.Revision != source.Version || !proto.Equal(entry.PostingDate, source.PostingDate) ||
			entry.JournalLineId != source.Lines[1].Id || entry.AccountId != selected[0] ||
			!proto.Equal(entry.Debit, source.Lines[1].Debit) || !proto.Equal(entry.Credit, source.Lines[1].Credit) ||
			entry.GetRunningBalance().GetMinorUnits() != -31900*int64(i+1) {
			t.Fatalf("entry %d doesn't tie to its source and expected running balance: %v, %v", i, entry, err)
		}
	}
	first, err := repo.GeneralLedger(ctx, accountTestOrganisationID, selected, "2026-08-10", "2026-08-10", 1)
	if err != nil || len(first) != 1 || first[0].JournalLineId != journals[0].Lines[1].Id {
		t.Fatalf("one-row selection for 10 August = %v, %v", first, err)
	}
	// A second requested account with no matching entries must not change
	// the result or shift the positions of the date and limit bindings.
	twoAccounts := []string{selected[0], "018f0000-0000-7000-8000-000000000499"}
	multiple, err := repo.GeneralLedger(ctx, accountTestOrganisationID, twoAccounts, "2026-08-10", "2026-08-10", 1)
	if err != nil || len(multiple) != 1 || !proto.Equal(multiple[0], first[0]) {
		t.Fatalf("one-row result with a second account filter = %v, %v", multiple, err)
	}
	overLimit := slices.Repeat(selected, 201)
	if got, err := repo.GeneralLedger(ctx, accountTestOrganisationID, overLimit, "2026-08-10", "2026-08-10", 1); got != nil ||
		!errors.Is(err, accounting.ErrJournalRepository) {
		t.Fatalf("oversized account filter returned %v, %v", got, err)
	}
	trial, debit, credit, revision, err := repo.TrialBalance(ctx, accountTestOrganisationID, "2026-08-10")
	if err != nil || len(trial) != 2 || debit != 95700 || credit != 95700 || revision != 3 ||
		trial[1].Account.Id != selected[0] || !proto.Equal(trial[1].LedgerNormalBalance, entries[2].RunningBalance) {
		t.Fatalf("trial balance doesn't tie after reopen: %v, %d/%d rev%d, %v", trial, debit, credit, revision, err)
	}
}
