import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InvoiceGenerator } from "../components/invoice-generator";
import { serializeQuoteDraft } from "../lib/tools/local-quote-draft";
import type { QuoteInput } from "../lib/tools/quote";

const quote: QuoteInput = {
  sellerName: "Example electrical", sellerAbn: "51 824 753 556", sellerAddress: "Melbourne VIC",
  customerName: "New customer", customerAddress: "Hawthorn VIC", reference: "QUO-014",
  quoteDate: "2026-10-01", validUntil: "2026-10-31", gstRegistered: true, notes: "Proposed terms",
  lines: [
    { description: "Callout", quantity: "1.5", unitPrice: "120.01", treatment: "taxable" },
    { description: "Other work", quantity: "1", unitPrice: "50.00", treatment: "gst-free" },
  ],
};

afterEach(cleanup);

function choose(json: string, size = new TextEncoder().encode(json).length) {
  const text = vi.fn(async () => json);
  fireEvent.change(screen.getByLabelText("Tammy quote draft JSON"), { target: { files: [{ size, text }] } });
  return text;
}

const field = (label: string | RegExp) => screen.getByLabelText<HTMLInputElement>(label);
const fill = (label: string | RegExp, value: string) => fireEvent.change(field(label), { target: { value } });
const button = (name: string) => screen.getByRole("button", { name });

describe("anonymous quote to editable invoice", () => {
  it("requires review and replaces rather than mixing customers, dates, notes and payment details", async () => {
    render(<InvoiceGenerator />);
    fill("Customer or business name *", "Old customer");
    fill("Customer ABN (optional)", "51824753556");
    fill("Invoice number *", "INV-009");
    fill(/Issue date/, "2026-09-01");
    fill("Due date *", "2026-09-30");
    fill("Payment instructions", "Previous reference");
    fill("Additional notes (optional)", "Old notes");

    const json = serializeQuoteDraft(quote);
    choose(json);
    const review = await screen.findByRole("region", { name: "Review quote" });
    expect(document.activeElement).toBe(button("Cancel"));
    expect(review.textContent).toContain("QUO-014");
    expect(within(review).getByText("31 Oct 2026").getAttribute("datetime")).toBe("2026-10-31");
    expect(within(review).getByText("$248.02").classList.contains("tabular-nums")).toBe(true);
    expect(within(review).getByText("$18.00").classList.contains("tabular-nums")).toBe(true);
    expect(field("Customer or business name *").value).toBe("Old customer");
    fireEvent.keyDown(button("Cancel"), { key: "Escape" });
    expect(field("Invoice number *").value).toBe("INV-009");
    expect(field("Payment instructions").value).toBe("Previous reference");
    expect(document.activeElement).toBe(button("Start from a quote"));

    choose(json);
    fireEvent.click(await screen.findByRole("button", { name: "Use quote details" }));
    expect(document.activeElement).toBe(field("Invoice number *"));
    expect(field("Business name *").value).toBe(quote.sellerName);
    expect(field("ABN *").value).toBe("51824753556");
    expect(field("Customer or business name *").value).toBe(quote.customerName);
    expect(field("Customer address *").value).toBe(quote.customerAddress);
    for (const label of ["Invoice number *", /Issue date/, "Due date *", "Customer ABN (optional)", "Payment instructions", "Additional notes (optional)"]) {
      expect(field(label).value).toBe("");
    }
    expect(screen.getByText(/Nothing has been issued or sent/)).toBeTruthy();
    const preview = within(screen.getByRole("complementary", { name: "Live invoice preview" }));
    expect(preview.getByText("$248.02")).toBeTruthy();
    expect(screen.getByDisplayValue("Taxable (10%)")).toBeTruthy();
    expect(screen.getByDisplayValue("GST-free")).toBeTruthy();
    fireEvent.change(screen.getAllByLabelText("Quantity")[0], { target: { value: "1" } });
    expect(preview.getByText("$182.01")).toBeTruthy();
    fireEvent.click(button("Download invoice PDF"));
    expect(screen.getByText("Add the invoice number, the issue date and the due date.")).toBeTruthy();
  });

  it("moves focus to Cancel in the same commit that opens the review", async () => {
    render(<InvoiceGenerator />);
    // The observer runs after the commit and before any later task, so it sees what a fast query sees.
    const focused = new Promise<Element | null>(resolve => {
      const observer = new MutationObserver(() => {
        if (!screen.queryByRole("region", { name: "Review quote" })) return;
        observer.disconnect();
        resolve(document.activeElement);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
    choose(serializeQuoteDraft(quote));
    await screen.findByRole("region", { name: "Review quote" });
    expect(await focused).toBe(button("Cancel"));
  });

  it("Escape cancels from the replace action without applying quote details", async () => {
    render(<InvoiceGenerator />);
    fill("Invoice number *", "INV-888");
    choose(serializeQuoteDraft(quote));
    const replace = await screen.findByRole("button", { name: "Use quote details" });
    replace.focus();
    fireEvent.keyDown(replace, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Review quote" })).toBeNull();
    expect(field("Invoice number *").value).toBe("INV-888");
    expect(document.activeElement).toBe(button("Start from a quote"));
  });

  it("does not invent a seller ABN or charge GST on a non-registered quote", async () => {
    render(<InvoiceGenerator />);
    choose(serializeQuoteDraft({ ...quote, gstRegistered: false, sellerAbn: "" }));
    fireEvent.click(await screen.findByRole("button", { name: "Use quote details" }));
    expect(field("ABN *").value).toBe("");
    expect(field("My business is registered for GST").checked).toBe(false);
    expect(screen.queryByLabelText("GST treatment")).toBeNull();
    expect(screen.getByText("$230.02", { selector: ".tools-paper-total dd" })).toBeTruthy();
    fireEvent.click(button("Download invoice PDF"));
    expect(screen.getByText(/^Add your ABN, the invoice number/)).toBeTruthy();
  });

  it("rejects oversized, malformed, unsupported and incomplete drafts without losing the invoice", async () => {
    render(<InvoiceGenerator />);
    fill("Customer or business name *", "Existing customer");
    const read = choose("", 50_001);
    expect((await screen.findByRole("alert")).textContent).toContain("50 KB");
    expect(read).not.toHaveBeenCalled();
    const json = serializeQuoteDraft(quote);
    for (const bad of [
      "{", json.replace('"version": 1', '"version": 2'),
      json.replace('"taxable"', '["taxable"]'),
      serializeQuoteDraft({ ...quote, quoteDate: "" }),
      serializeQuoteDraft({ ...quote, sellerAbn: "123" }),
    ]) {
      choose(bad);
      expect((await screen.findByRole("alert")).textContent).toContain("Your invoice hasn’t changed.");
      expect(screen.queryByRole("button", { name: "Use quote details" })).toBeNull();
      expect(field("Customer or business name *").value).toBe("Existing customer");
      expect(button("Download invoice PDF").matches(":disabled")).toBe(false);
    }
  });
});
