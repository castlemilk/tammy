import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { compileQuote, type QuoteInput } from "../lib/tools/quote";
import { QuoteGenerator } from "../components/quote-generator";

const fixture: QuoteInput = {
  sellerName: "Sample Business", sellerAbn: "51 824 753 556",
  sellerAddress: "Melbourne VIC", customerName: "Example Customer",
  customerAddress: "Victoria", reference: "QUO-001",
  quoteDate: "2026-11-05", validUntil: "2026-12-05",
  gstRegistered: true, notes: "Illustrative prices",
  lines: [
    { description: "Consulting", quantity: "1.5", unitPrice: "120.00", treatment: "taxable" },
    { description: "GST-free item", quantity: "1", unitPrice: "50.00", treatment: "gst-free" },
  ],
};
afterEach(cleanup);

describe("Tammy anonymous quote generator", () => {
  it("reuses validated exact-cent invoice totals without issuing", () => {
    const result = compileQuote(fixture);
    expect(result.totals).toMatchObject({ subtotalMinor: 23000, gstMinor: 1800, totalMinor: 24800 });
    expect(result.reference).toBe("QUO-001");
    expect(result.draft.number).toBe("QUO-001");
    expect(result.sellerAbn).toBe("51824753556");
  });

  it("never charges GST when the seller is not registered", () => {
    const result = compileQuote({ ...fixture, gstRegistered: false });
    expect(result.totals).toMatchObject({ subtotalMinor: 23000, gstMinor: 0, totalMinor: 23000 });
    expect(result.draft.lines.every((line) => line.taxTreatment === "out-of-scope")).toBe(true);
  });

  it("rejects bad dates, ABNs, malformed prices and missing line descriptions", () => {
    expect(() => compileQuote({ ...fixture, validUntil: "2026-10-01" })).toThrow();
    expect(() => compileQuote({ ...fixture, sellerAbn: "12345678901" })).toThrow();
    expect(() => compileQuote({ ...fixture, quoteDate: "" })).toThrow();
    expect(() => compileQuote({ ...fixture, lines: [{ ...fixture.lines[0]!, unitPrice: "1e4" }] })).toThrow();
    expect(() => compileQuote({ ...fixture, lines: [{ ...fixture.lines[0]!, description: "" }] })).toThrow();
  });

  it("shows quote identity and works with browser print only after input validation", () => {
    const spy = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<QuoteGenerator />);
    const btn = screen.getByRole("button", { name: "Print or save quote as PDF" });
    fireEvent.click(btn);
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Add your business name, the customer name, the quote date, the valid-until date and a description of the work.");
    expect(screen.getAllByText(/Business name/).length).toBeGreaterThan(0);

    fireEvent.change(screen.getByLabelText("Business name *"), { target: { value: "Sample Business" } });
    fireEvent.change(screen.getByLabelText("Customer name *"), { target: { value: "Example Customer" } });
    fireEvent.change(screen.getByLabelText("Quote date *"), { target: { value: "2026-11-05" } });
    fireEvent.change(screen.getByLabelText("Valid until *"), { target: { value: "2026-12-05" } });
    fireEvent.change(screen.getByLabelText("Description *"), { target: { value: "Service" } });
    fireEvent.change(screen.getByLabelText("Unit price (ex GST, AUD)"), { target: { value: "100.00" } });
    fireEvent.click(btn);
    expect(spy).toHaveBeenCalledOnce();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("region", { name: "Quote line items" }).tabIndex).toBe(0);
    expect(screen.getByText(/Not a tax invoice or payment request/)).toBeTruthy();
    spy.mockRestore();
  });
});
