"use client";

import { useLayoutEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from "react";
import { formatAud } from "@tammy/invoices/model";
import { readQuoteDraft } from "../lib/tools/local-quote-draft";
import { compileQuote, type QuoteInput } from "../lib/tools/quote";
import { Button } from "./ui/button";

export type InvoiceSource = Pick<QuoteInput,
  "sellerName" | "sellerAbn" | "sellerAddress" | "customerName" | "customerAddress" |
  "gstRegistered" | "lines"
>;

const reviewDate = new Intl.DateTimeFormat("en-AU", {
  day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
});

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
  const cancel = useRef<HTMLButtonElement>(null);
  const [reading, setReading] = useState(false);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");

  // Before paint: a passive effect leaves a gap where the review is open but focus is still behind it.
  useLayoutEffect(() => {
    if (review) cancel.current?.focus();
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

  function cancelOnEscape(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "Escape") return;
    event.preventDefault();
    dismiss();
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
    {review && <section aria-label="Review quote" className="grid min-w-0 gap-3 border-t border-border pt-3 text-sm">
      <div id="quote-summary" className="grid gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <strong>Quote <span className="tabular-nums">{review.reference}</span></strong>
          <p className="text-xs text-muted-foreground">Valid until{" "}
            <time className="tabular-nums whitespace-nowrap" dateTime={review.validUntil}>
              {reviewDate.format(new Date(review.validUntil))}
            </time>
          </p>
        </div>
        <p>{review.source.sellerName} to {review.source.customerName}</p>
        <p className="text-xs text-muted-foreground">{review.source.lines.length} {review.source.lines.length === 1 ? "item" : "items"}</p>
        <dl className="grid grid-cols-2 gap-x-3 border-b border-border pb-3">
          <div><dt className="text-xs text-muted-foreground">Quote total</dt><dd className="tabular-nums font-semibold">{formatAud(review.totalMinor)}</dd></div>
          <div><dt className="text-xs text-muted-foreground">GST included</dt><dd className="tabular-nums">{formatAud(review.gstMinor)}</dd></div>
        </dl>
      </div>
      <p id="replace-warning">This replaces the current invoice details. Only the business, customer and line items carry over. Your quote file stays unchanged.</p>
      <div className="flex flex-wrap gap-2">
        <Button ref={cancel} variant="outline" size="sm" aria-describedby="quote-summary replace-warning"
          onClick={dismiss} onKeyDown={cancelOnEscape}>Cancel</Button>
        <Button size="sm" disabled={disabled} aria-describedby="replace-warning"
          onKeyDown={cancelOnEscape} onClick={() => {
            const { source, reference } = review;
            setReview(null);
            setCopied(reference);
            onConfirm(source);
          }}>Use quote details</Button>
      </div>
    </section>}
    {copied && !review && !error && <output className="tools-success">
      Copied from quote {copied}. Review the details and enter a new invoice number and dates. Nothing has been issued or sent.
    </output>}
  </div>;
}
