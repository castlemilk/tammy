import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { JournalEntry } from "../components/mdx/journal-entry";
import { ReviewChecklist } from "../components/mdx/review-checklist";
import { ScenarioExplorer } from "../components/mdx/scenario-explorer";
import { BarChart, Callout, MoneyTable } from "../components/mdx/tammy-components";
import { textOf } from "./support/site";

afterEach(cleanup);

describe("Journal article blocks", () => {
  it("switches a clearly labelled scenario without affecting the original case", () => {
    const { container } = render(<ScenarioExplorer title="Two GST bases" scenarios={[
      { label: "Cash", context: "Paid in July", rows: [["June quarter", "$0"], ["September quarter", "$100"]], conclusion: "July is the reporting month." },
      { label: "Non-cash", context: "Invoiced in June", rows: [["June quarter", "$100"], ["September quarter", "$0"]], conclusion: "June is the reporting month." },
    ]} />);
    const shown = () => textOf(container.querySelector(".tammy-mdx-scenario-data"));
    const choice = (name: string) => screen.getByRole("button", { name });
    expect(choice("Cash").getAttribute("aria-pressed")).toBe("true");
    expect(shown()).toContain("Paid in July");
    fireEvent.click(choice("Non-cash"));
    expect(choice("Non-cash").getAttribute("aria-pressed")).toBe("true");
    expect(shown()).toContain("Invoiced in June");
    expect(shown()).toContain("June is the reporting month.");
    fireEvent.click(choice("Cash"));
    expect(shown()).toContain("Paid in July");
  });

  it("allows checklist selection and a working reset, with no persistence claim", () => {
    render(<ReviewChecklist title="Monthly review" items={["Confirm the period", "Reconcile movements", "Retain evidence"]} />);
    const reset = screen.getByRole<HTMLButtonElement>("button", { name: "Reset checklist" });
    expect(screen.getByText("0 of 3 reviewed")).toBeTruthy();
    expect(reset.disabled).toBe(true);
    fireEvent.click(screen.getByRole("checkbox", { name: "Confirm the period" }));
    expect(screen.getByText("1 of 3 reviewed")).toBeTruthy();
    expect(reset.disabled).toBe(false);
    fireEvent.click(reset);
    expect(screen.getByText("0 of 3 reviewed")).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: "Confirm the period" }).checked).toBe(false);
    expect(screen.getByText(/selections are not saved/)).toBeTruthy();
  });

  it("totals a balanced journal and refuses an unbalanced one", () => {
    const { container } = render(<JournalEntry title="Deposits" note="Illustrative" lines={[
      { account: "Bank", debitCents: 870000 },
      { account: "Sales", creditCents: 200000 },
      { account: "GST", creditCents: 20000 },
      { account: "Loan", creditCents: 500000 },
      { account: "Capital", creditCents: 150000 },
    ]} />);
    expect(screen.getByRole("rowheader", { name: "Loan" })).toBeTruthy();
    expect([...container.querySelectorAll("tfoot td")].map(textOf)).toEqual(["$8,700.00", "$8,700.00"]);
    expect(() => render(<JournalEntry title="Unbalanced" lines={[
      { account: "Bank", debitCents: 10000 }, { account: "Income", creditCents: 9000 },
    ]} />)).toThrow(/balanced debit and credit/);
  });

  it("keeps chart values accessible in a semantic table", () => {
    const { container } = render(<BarChart title="Example cost comparison" unit="AUD" items={[
      { label: "First", value: 120, detail: "Illustrative" },
      { label: "Second", value: 80, detail: "Illustrative" },
    ]} />);
    const table = container.querySelector<HTMLElement>(".tammy-mdx-chart-data");
    expect(within(table as HTMLElement).getByRole("columnheader", { name: "Scenario" })).toBeTruthy();
    expect(within(table as HTMLElement).getByRole("rowheader", { name: "Second" })).toBeTruthy();
    expect(textOf(table)).toContain("80 AUD");
  });

  it("rejects invalid chart data and inconsistent table widths, and titles a callout", () => {
    expect(() => render(<BarChart title="Invalid" unit="AUD" items={[{ label: "Bad", value: -1 }]} />)).toThrow();
    expect(() => render(<MoneyTable caption="Invalid" columns={["A", "B"]} rows={[["A"]]} />)).toThrow();
    const { container } = render(<Callout title="The distinction">A real explanation.</Callout>);
    expect(textOf(container.querySelector(".tammy-mdx-callout-title"))).toBe("The distinction");
  });
});
