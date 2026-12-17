"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { formatAud } from "@tammy/invoices/model";
import { readQuoteDraft } from "../lib/tools/local-quote-draft";
import { compileQuote, type QuoteInput } from "../lib/tools/quote";
import { Button } from "./ui/button";

export type InvoiceSource = Pick<QuoteInput,
  "sellerName" | "sellerAbn" | "sellerAddress" | "customerName" | "customerAddress" |
  "gstRegistered" | "lines"
>;

type Review = {
  source: InvoiceSource;
  reference: string;
  validUntil: string;
  totalMinor: number;
  gstMinor: number;
};

export function QuoteInvoiceImport({ disabled, onConfirm }: {
  disabled: boolean;
  onConfirm: (source: InvoiceSource) => void;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const reviewPanel = useRef<HTMLElement>(null);
  const [reading, setReading] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (review) reviewPanel.current?.focus();
  }, [review]);

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    setError("");
    setReview(null);
    setReading(true);
    try {
      // Saved files may be incomplete. Validate the proposal before offering to copy it.
      const input = await readQuoteDraft(file);
      const { draft, reference, sellerName, sellerAbn, totals } = compileQuote(input);
      setReview({
        reference, validUntil: draft.dueDate,
        totalMinor: totals.totalMinor, gstMinor: totals.gstMinor,
        source: {
          sellerName, sellerAbn, sellerAddress: draft.sellerAddress,
          customerName: draft.customerName, customerAddress: draft.customerAddress,
          gstRegistered: draft.gstRegistered, lines: input.lines,
        },
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to read this quote.");
    } finally {
      setReading(false);
    }
  }

  function dismiss() {
    setReview(null);
    trigger.current?.focus();
  }

  return <div className="mb-4 grid min-w-0 gap-2 wrap-anywhere">
    <div className="flex flex-wrap items-center gap-2">
      <Button ref={trigger} variant="outline" size="sm" disabled={disabled} loading={reading}
        aria-describedby="quote-file-hint" onClick={() => fileInput.current?.click()}>
        Start from a quote
      </Button>
      <input hidden ref={fileInput} type="file" accept=".json,application/json" aria-label="Tammy quote draft JSON"
        disabled={disabled || reading} onChange={event => void selectFile(event)} />
      <span id="quote-file-hint" className="tools-help">Choose a Tammy draft JSON file, not a PDF.</span>
    </div>
    {error && <p className="tools-error" role="alert">{error} Your invoice hasn’t changed.</p>}
    {review && <section ref={reviewPanel} tabIndex={-1} aria-label="Review quote" aria-describedby="quote-summary replace-warning"
      className="grid min-w-0 gap-2 rounded-md border border-border p-3 text-sm">
      <div id="quote-summary">
        <strong>Quote {review.reference}</strong> · Valid until {review.validUntil}
        <p>{review.source.sellerName} → {review.source.customerName}</p>
        <p>{review.source.lines.length} {review.source.lines.length === 1 ? "item" : "items"} · {formatAud(review.totalMinor)} total · {formatAud(review.gstMinor)} GST</p>
      </div>
      <p id="replace-warning">This replaces the current invoice details. Only the business, customer and line items carry over. Your quote file stays unchanged.</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={disabled} aria-describedby="replace-warning" onClick={() => {
          onConfirm(review.source);
          setCopied(review.reference);
          dismiss();
        }}>Use quote details</Button>
        <Button variant="outline" size="sm" onClick={dismiss}>Cancel</Button>
      </div>
    </section>}
    {copied && !review && !error && <output className="tools-success">
      Copied from quote {copied}. Review the details and enter a new invoice number and dates. Nothing has been issued or sent.
    </output>}
  </div>;
}
