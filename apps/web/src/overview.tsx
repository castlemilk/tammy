import { api } from "./api";
import {
  ArrowRight,
  ChevronRight,
  FilePlus2,
  IconBanking,
  IconDocuments,
  IconGstBas,
} from "./icons";
import { formatAmount, sumAmounts } from "./money";
import { AppLink } from "./shell";
import { useRemote } from "./use-remote";
import { displayDate } from "./utils";

const attentionTargets = [
  { match: "bank", path: "/banking", icon: IconBanking },
  { match: "bas", path: "/gst-bas", icon: IconGstBas },
  { match: "", path: "/documents", icon: IconDocuments },
] as const;

function attentionTarget(kind: string) {
  const key = kind.toLowerCase();
  return attentionTargets.find((target) => key.includes(target.match)) ?? attentionTargets[2];
}

const firstSteps = [
  ["Set up your accounts", "Create ordinary accounts to get started", "/accounts"],
  ["Record a transaction", "Add a journal to record an entry", "/journals"],
  ["Review your balances", "Check your trial balance when you’re ready", "/trial-balance"],
] as const;

export function OverviewScreen({ navigate }: { navigate: (path: string) => void }) {
  const overview = useRemote("overview", api.overview);
  const journals = useRemote("journals", api.journals);
  const summary = overview.state.status === "ready" ? overview.state.value : undefined;
  const latest = journals.state.status === "ready" ? journals.state.value.journals.slice(0, 5) : [];
  // The first steps are for a new workspace only; established books don't need them.
  const isNew = journals.state.status === "ready" && latest.length === 0;
  const cards = [
    {
      title: "Documents",
      value: summary ? String(summary.documentsNeedingReview) : "—",
      detail: "need review",
      path: "/documents",
    },
    {
      title: "Banking",
      value: summary ? String(summary.bankingLinesNeedingReconciliation) : "—",
      detail: "need reconciliation",
      path: "/banking",
    },
    {
      title: "GST & BAS",
      value: summary ? (summary.currentDraftBasWorkpapers > 0 ? "Draft" : "No draft") : "—",
      detail: summary?.currentDraftBasWorkpapers
        ? "retained, not lodged"
        : "local workpaper not started",
      path: "/gst-bas",
    },
  ];
  return (
    <div className="screen">
      <div className="page-heading">
        <div>
          <h1>Overview</h1>
          <p>What needs attention across documents, banking and GST</p>
        </div>
        <AppLink className="button primary" navigate={navigate} to="/journals">
          <FilePlus2 aria-hidden="true" />
          New journal
        </AppLink>
      </div>
      {overview.state.status === "error" ? (
        <p className="notice error" role="alert">
          {overview.state.message}{" "}
          <button className="text-button" onClick={overview.reload} type="button">
            Retry
          </button>
        </p>
      ) : null}
      <div className="summary-grid">
        {cards.map((card) => (
          <AppLink className="summary-card" key={card.title} navigate={navigate} to={card.path}>
            <strong>{card.title}</strong>
            <b className={/^\d/.test(card.value) ? "figure" : undefined}>{card.value}</b>
            <span>{card.detail}</span>
          </AppLink>
        ))}
      </div>
      <div className={isNew ? "overview-grid" : "screen"}>
        <section className="panel attention-panel">
          <h2>Needs attention</h2>
          {overview.state.status === "loading" ? (
            <p className="loading">Loading your books…</p>
          ) : summary?.attentionItems.length ? (
            <ul className="attention-list">
              {summary.attentionItems.map((item, index) => {
                const { icon: Icon, path } = attentionTarget(item.kind);
                return (
                  <li key={`${item.kind}-${item.resourceId ?? index}`}>
                    <AppLink navigate={navigate} to={path}>
                      <Icon aria-hidden="true" />
                      <span>{item.label}</span>
                      <ChevronRight aria-hidden="true" />
                    </AppLink>
                  </li>
                );
              })}
            </ul>
          ) : summary ? (
            <div className="empty-content">
              {isNew ? (
                <>
                  <h3>Your workspace is ready</h3>
                  <p>Create your accounts, then record your first transaction</p>
                </>
              ) : (
                <>
                  <h3>No items need attention</h3>
                  <p>Review your records whenever you need to</p>
                </>
              )}
            </div>
          ) : null}
        </section>
        {isNew ? (
          <section className="panel next-panel">
            <h2>Next steps</h2>
            <ol className="next-list">
              {firstSteps.map(([title, detail, path], index) => (
                <li key={title}>
                  <AppLink navigate={navigate} to={path}>
                    <span className="step-number">{index + 1}</span>
                    <span>
                      <strong>{title}</strong>
                      <small>{detail}</small>
                    </span>
                    <ChevronRight aria-hidden="true" />
                  </AppLink>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </div>
      <section className="panel recent-panel">
        <div className="panel-heading">
          <h2>Recent journals</h2>
          <AppLink className="text-link" navigate={navigate} to="/journals">
            View all <ArrowRight aria-hidden="true" />
          </AppLink>
        </div>
        {journals.state.status === "error" ? (
          <p className="notice error" role="alert">
            {journals.state.message}
          </p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th className="optional-col">Reference</th>
                  <th>Description</th>
                  <th className="numeric">Debit (AUD)</th>
                  <th className="numeric optional-col">Credit (AUD)</th>
                </tr>
              </thead>
              <tbody>
                {latest.map((journal) => (
                  <tr key={journal.id}>
                    <td>{displayDate(journal.date)}</td>
                    <td className="optional-col">{journal.reference || "—"}</td>
                    <td>{journal.description || "—"}</td>
                    <td className="numeric">
                      {formatAmount(sumAmounts(journal.lines.map((line) => line.debitMinor)))}
                    </td>
                    <td className="numeric optional-col">
                      {formatAmount(sumAmounts(journal.lines.map((line) => line.creditMinor)))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {journals.state.status === "loading" ? (
              <p className="loading">Loading journals…</p>
            ) : latest.length === 0 ? (
              <div className="empty-content compact">
                <h3>No journals yet</h3>
                <p>Entries you post will be listed here</p>
              </div>
            ) : null}
          </div>
        )}
      </section>
    </div>
  );
}
