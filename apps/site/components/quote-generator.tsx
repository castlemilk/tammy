"use client";
import { useMemo, useState, type ChangeEvent } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Checkbox } from "./ui/checkbox";
import { Select } from "./ui/select";
import { Textarea } from "./ui/textarea";
import { serializeQuoteDraft, readQuoteDraft } from "../lib/tools/local-quote-draft";
import type { QuoteInput } from "../lib/tools/quote";
import { formatAud } from "@tammy/invoices/model";
import { compileQuote, type QuoteLineInput } from "../lib/tools/quote";
import { australianShortDate } from "../lib/tools/calculations";
import { missingDetails, plainDocumentError, previewTotals } from "../lib/tools/document-errors";
import { useBrowserReady } from "./use-browser-ready";

const emptyLine = (): QuoteLineInput => ({
  description: "", quantity: "1", unitPrice: "0.00", treatment: "taxable",
});
export function QuoteGenerator() {
  const ready = useBrowserReady();
  const [sellerName, setSellerName] = useState("");
  const [sellerAbn, setSellerAbn] = useState("");
  const [sellerAddress, setSellerAddress] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerAddress, setCustomerAddress] = useState("");
  const [reference, setReference] = useState("QUO-001");
  const [quoteDate, setQuoteDate] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [gstRegistered, setGstRegistered] = useState(false);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<QuoteLineInput[]>([emptyLine()]);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("error");
  function feedback(text: string, kind: "success" | "error" = "error") {
    setMessage(text);
    setMessageKind(kind);
  }
  const [pdfBusy, setPdfBusy] = useState(false);

  const compiled = useMemo(() => {
    try {
      const result = compileQuote({
        sellerName, sellerAbn, sellerAddress, customerName, customerAddress,
        reference, quoteDate, validUntil, gstRegistered, notes, lines,
      });
      return { result, error: "" };
    } catch (error) {
      return { result: null, error: error instanceof Error ? error.message : "Check the quote details." };
    }
  }, [sellerName, sellerAbn, sellerAddress, customerName, customerAddress, reference, quoteDate, validUntil, gstRegistered, notes, lines]);

  const preview = useMemo(
    () => previewTotals(lines.map((line) => ({ quantity: line.quantity, price: line.unitPrice, treatment: line.treatment })), gstRegistered),
    [lines, gstRegistered],
  );
  /** What to say when the quote can't be produced yet: everything blank first, then the first bad value. */
  function problem() {
    return missingDetails([
      ["your business name", sellerName], ["the customer name", customerName], ["the reference", reference],
      ["the quote date", quoteDate], ["the valid-until date", validUntil],
      ...lines.map((line, index): [string, string] => [
        lines.length === 1 ? "a description of the work" : `a description for item ${index + 1}`, line.description,
      ]),
    ]) || plainDocumentError(compiled.error);
  }

  const updateLine = (index: number, patch: Partial<QuoteLineInput>) => {
    setLines((previous) => previous.map((line, i) => i === index ? { ...line, ...patch } : line));
    setMessage("");
  };
  function print() {
    try {
      if (!compiled.result) throw new Error(problem() || "Complete the quote before printing.");
      setMessage("");
      window.print();
    } catch (error) {
      feedback(error instanceof Error ? error.message : "Unable to print. Check your quote.");
    }
  }


  function currentDraft(): QuoteInput {
    return {sellerName,sellerAbn,sellerAddress,customerName,customerAddress,reference,
      quoteDate,validUntil,gstRegistered,notes,lines};
  }

  function saveDraft() {
    try {
      const json=serializeQuoteDraft(currentDraft());
      const url=URL.createObjectURL(new Blob([json],{type:"application/json"}));
      const link=document.createElement("a");
      link.href=url;
      link.download="tammy-quote-"+(reference.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,40)||"draft")+".json";
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      feedback("Draft saved to your device as JSON. It remains your responsibility to keep the file private.", "success");
    }catch(e){feedback(e instanceof Error?e.message:"Unable to export quote draft.");}
  }
  async function loadDraft(event: ChangeEvent<HTMLInputElement>) {
    const file=event.target.files?.[0];
    if(!file)return;
    try{
      const data=await readQuoteDraft(file);
      setSellerName(data.sellerName);setSellerAbn(data.sellerAbn);
      setSellerAddress(data.sellerAddress);setCustomerName(data.customerName);
      setCustomerAddress(data.customerAddress);setReference(data.reference);
      setQuoteDate(data.quoteDate);setValidUntil(data.validUntil);
      setGstRegistered(data.gstRegistered);setNotes(data.notes);
      setLines([...data.lines]);
      feedback("Draft loaded from your local file. Review it before exporting a quote.", "success");
    }catch(e){feedback(e instanceof Error?e.message:"Unable to open quote draft.");}
    finally{event.target.value="";}
  }

  async function downloadQuotePdf() {
    setMessage("");
    if(!compiled.result){feedback(problem() || "Complete valid quote details first.");return;}
    setPdfBusy(true);
    try{
      // Exactly the same local WASM renderer as invoices, with a quote-only template.
      const { renderBrowserQuotePdf }=await import("@tammy/invoices/pdf-browser");
      const pdf=await renderBrowserQuotePdf({
        draft:compiled.result.draft,
        sellerName:compiled.result.sellerName,
        sellerAbn:compiled.result.sellerAbn,
      });
      const buffer=new ArrayBuffer(pdf.byteLength);
      new Uint8Array(buffer).set(pdf);
      const url=URL.createObjectURL(new Blob([buffer],{type:"application/pdf"}));
      const link=document.createElement("a");
      link.href=url;
      link.download="quote-"+(reference.replace(/[^a-zA-Z0-9_-]/g,"-").slice(0,40)||"estimate")+".pdf";
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),1000);
      feedback("Quote PDF generated locally. This has not issued an invoice or saved an accounting entry.", "success");
    }catch(e){feedback(e instanceof Error?e.message:"Unable to generate the quote PDF.");}
    finally{setPdfBusy(false);}
  }

  return <div className="tools-invoice-grid tools-quote-layout">
    <fieldset className="tools-invoice-form tools-quote-form tools-document-fields" disabled={!ready} aria-busy={!ready} aria-labelledby="quote-editor-heading">
      <div className="tools-form-heading">
        <div><h2 id="quote-editor-heading">Quote details</h2></div>
        <span className="tools-local-indicator">{ready ? "On-device only" : "Preparing form…"}</span>
      </div>
      <noscript><p className="tools-help">Enable JavaScript to prepare and export a quote in your browser.</p></noscript>
      <fieldset className="tools-form-section"><legend>From</legend>
        <div className="tools-form-two">
          <label className="tools-field" htmlFor="quote-seller-name"><span>Business name *</span><Input id="quote-seller-name" value={sellerName} maxLength={256} onChange={(event) => setSellerName(event.target.value)} /></label>
          <label className="tools-field" htmlFor="quote-seller-abn"><span>ABN (optional)</span><Input id="quote-seller-abn" inputMode="numeric" maxLength={20} value={sellerAbn} onChange={(event) => setSellerAbn(event.target.value)} /></label>
        </div>
        <label className="tools-field" htmlFor="quote-seller-address"><span>Business address</span><Textarea id="quote-seller-address" value={sellerAddress} rows={2} maxLength={1000} onChange={(event) => setSellerAddress(event.target.value)} /></label>
        <label className="tools-check" htmlFor="quote-gst-registered"><Checkbox id="quote-gst-registered" checked={gstRegistered} onChange={(event) => setGstRegistered(event.target.checked)} /><span>My business is registered for GST</span></label>
      </fieldset>
      <fieldset className="tools-form-section"><legend>Customer</legend>
        <div className="tools-form-two">
          <label className="tools-field" htmlFor="quote-customer-name"><span>Customer name *</span><Input id="quote-customer-name" value={customerName} maxLength={200} onChange={(event) => setCustomerName(event.target.value)} /></label>
          <label className="tools-field" htmlFor="quote-customer-address"><span>Customer address</span><Input id="quote-customer-address" value={customerAddress} maxLength={1000} onChange={(event) => setCustomerAddress(event.target.value)} /></label>
        </div>
      </fieldset>
      <fieldset className="tools-form-section"><legend>Quote</legend>
        <div className="tools-form-three">
          <label className="tools-field" htmlFor="quote-reference"><span>Reference *</span><Input id="quote-reference" value={reference} maxLength={40} onChange={(event) => setReference(event.target.value)} /></label>
          <label className="tools-field" htmlFor="quote-date"><span>Quote date *</span><Input id="quote-date" type="date" value={quoteDate} onChange={(event) => setQuoteDate(event.target.value)} /></label>
          <label className="tools-field" htmlFor="quote-valid-until"><span>Valid until *</span><Input id="quote-valid-until" type="date" min={quoteDate || undefined} value={validUntil} onChange={(event) => setValidUntil(event.target.value)} /></label>
        </div>
      </fieldset>
      <fieldset className="tools-form-section"><legend>Items and amounts</legend>
        {lines.map((line, i) => <div className="tools-line-editor" key={i}>
          <div className="tools-line-head"><strong>Item {i + 1}</strong><button type="button" className="tools-plain-action" disabled={lines.length === 1} aria-label={`Remove item ${i + 1}`} onClick={() => setLines((previous) => previous.filter((_, j) => i !== j))}>Remove</button></div>
          <label className="tools-field" htmlFor={"quote-line-description-"+i}><span>Description *</span><Input id={"quote-line-description-"+i} maxLength={500} value={line.description} onChange={(e) => updateLine(i, { description: e.target.value })} /></label>
          <div className="tools-form-three">
            <label className="tools-field" htmlFor={"quote-line-quantity-"+i}><span>Quantity</span><Input id={"quote-line-quantity-"+i} inputMode="decimal" value={line.quantity} onChange={(e) => updateLine(i, { quantity: e.target.value })}/></label>
            <label className="tools-field" htmlFor={"quote-line-price-"+i}><span>Unit price (ex GST, AUD)</span><Input id={"quote-line-price-"+i} inputMode="decimal" value={line.unitPrice} onChange={(e) => updateLine(i, { unitPrice: e.target.value })}/></label>
            {gstRegistered && <label className="tools-field" htmlFor={"quote-line-treatment-"+i}><span>Tax treatment</span><Select id={"quote-line-treatment-"+i} value={line.treatment} onChange={(e) => updateLine(i, { treatment: e.target.value as QuoteLineInput["treatment"] })}><option value="taxable">Taxable (10%)</option><option value="gst-free">GST-free</option></Select></label>}
          </div>
        </div>)}
        <button className="tools-add-item" type="button" disabled={lines.length >= 20} onClick={() => setLines((previous) => [...previous, emptyLine()])}>+ Add line item</button>
      </fieldset>
      <fieldset className="tools-form-section"><legend>Notes</legend><label className="tools-field" htmlFor="quote-notes"><span>Notes and assumptions</span><Textarea id="quote-notes" rows={3} maxLength={2000} value={notes} onChange={(e) => setNotes(e.target.value)}/></label></fieldset>
      <div className="tools-form-actions">
        <Button className="tools-download" loading={pdfBusy} onClick={()=>void downloadQuotePdf()}>Download quote PDF</Button>
        {message && (messageKind === "error" ? <p className="tools-error" role="alert">{message}</p> : <output className="tools-success">{message}</output>)}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={print}>Print or save quote as PDF</Button>
          <Button variant="outline" onClick={saveDraft}>Download draft JSON</Button>
        </div>
        <label htmlFor="quote-draft-upload" className="mt-3 block text-sm font-semibold text-foreground">Import a saved quote draft</label>
        <Input id="quote-draft-upload" type="file" accept=".json,application/json"
          aria-label="Import quote draft JSON" onChange={(event)=>void loadDraft(event)} className="mt-1 cursor-pointer" />
        <p className="tools-help">The PDF and optional JSON draft are created locally. The JSON draft contains the customer details you entered and is not encrypted; keep it in a private location. No account, upload, invoicing or delivery occurs.</p>
      </div>
    </fieldset>
    <aside className="tools-invoice-preview tools-quote-preview" aria-label="Live quote preview">
      <div className="tools-preview-toolbar"><span>Live estimate preview</span><span>Not an invoice</span></div>
      <article className="tools-invoice-paper tools-quote-paper">
        <div className="tools-paper-heading"><div><strong>{sellerName || "Your business"}</strong></div><h2>Quote</h2></div>
        <dl className="tools-invoice-metadata">
          <div><dt>Reference</dt><dd>{reference || "Not set"}</dd></div>
          <div><dt>Date</dt><dd>{quoteDate ? australianShortDate(quoteDate) : "Not set"}</dd></div>
          <div><dt>Valid until</dt><dd>{validUntil ? australianShortDate(validUntil) : "Not set"}</dd></div>
        </dl>
        <div className="tools-paper-parties"><div><span>Prepared by</span><strong>{sellerName || "Business name"}</strong><p>{sellerAddress}</p>{sellerAbn && <small>ABN {sellerAbn}</small>}</div><div><span>Prepared for</span><strong>{customerName || "Customer name"}</strong><p>{customerAddress}</p></div></div>
        <p className="tools-paper-scroll-hint" id="quote-scroll-hint">Scroll the line items to see GST and totals.</p>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- The named overflow region needs focus for keyboard scrolling. */}
        <section className="tools-paper-table-scroll tools-quote-table-scroll" aria-label="Quote line items" aria-describedby="quote-scroll-hint" tabIndex={0}>
        <table className="tools-paper-items">
          <thead><tr><th scope="col">Description</th><th scope="col">Qty</th><th scope="col">Unit ex GST</th><th scope="col">GST</th><th scope="col">Total</th></tr></thead>
          <tbody>{lines.map((line, i) => <tr key={i}>
            <td>{line.description || "Work description"}</td><td>{line.quantity}</td>
            <td>{preview ? formatAud(preview.unitPrices[i] ?? 0) : "–"}</td>
            <td>{preview?.totals.lines[i] ? formatAud(preview.totals.lines[i].gstMinor) : "–"}</td>
            <td>{preview?.totals.lines[i] ? formatAud(preview.totals.lines[i].totalMinor) : "–"}</td>
          </tr>)}</tbody>
        </table>
        </section>
        <dl className="tools-paper-totals">
          <div><dt>Subtotal (ex GST)</dt><dd>{preview ? formatAud(preview.totals.subtotalMinor) : "–"}</dd></div>
          <div><dt>GST</dt><dd>{preview ? formatAud(preview.totals.gstMinor) : "–"}</dd></div>
          <div className="tools-paper-total"><dt>Estimated total</dt><dd>{preview ? formatAud(preview.totals.totalMinor) : "–"}</dd></div>
        </dl>
        {notes && <p className="tools-paper-note"><strong>Assumptions:</strong> {notes}</p>}
        <p className="tools-paper-disclaimer">Quote only. Not a tax invoice or payment request. Acceptance, scheduling and variations must be agreed separately.</p>
      </article>
    </aside>
  </div>;
}
