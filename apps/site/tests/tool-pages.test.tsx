import type { Metadata } from "next";
import type { ComponentType } from "react";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ToolsPage, { metadata as toolsMetadata } from "../app/tools/page";
import { AbnChecker } from "../components/abn-checker";
import { BasWorkpaper } from "../components/bas-workpaper";
import { BreakEvenCalculator } from "../components/break-even-calculator";
import { CashRunwayCalculator } from "../components/cash-runway-calculator";
import { InvoiceDueDateCalculator } from "../components/invoice-due-date-calculator";
import { InvoiceGenerator } from "../components/invoice-generator";
import { ProfitMarginCalculator } from "../components/profit-margin-calculator";
import { TaxReturnChecklist } from "../components/tax-return-checklist";
import { ToolLibrary } from "../components/tool-library";
import { matchTools, publicTools, toolCategories } from "../lib/tool-library";
import { brokenLinks, sorted, structuredData, textOf } from "./support/site";

afterEach(cleanup);
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));

describe("every tool page", () => {
  it.each(publicTools.map((tool) => [tool.href, tool] as const))("%s has its own heading, canonical route and working links", async (href, tool) => {
    const { default: Page, metadata } = await import(`../app/tools/${href.slice("/tools/".length)}/page.tsx`) as { default: ComponentType; metadata: Metadata };
    const { container } = render(<Page />);
    expect(container.querySelectorAll("h1")).toHaveLength(1);
    expect(metadata.alternates).toEqual({ canonical: href });
    expect(structuredData(container)).toContainEqual(expect.objectContaining({ "@type": "WebApplication", url: `https://tammy.tax${href}` }));
    expect(brokenLinks(container)).toEqual([]);
    expect(container.querySelector("main")?.id).toBe(container.querySelector("a.skip-link")?.getAttribute("href")?.slice(1));
    expect(tool.name.length).toBeGreaterThan(7);
    expect(tool.summary.length).toBeGreaterThan(30);
  });
});

describe("tools directory", () => {
  const results = () => screen.getAllByRole("link").map((link) => link.getAttribute("href"));
  const count = () => screen.getByRole("status").textContent;

  it("lists every tool on /tools over the light footer", () => {
    const { container } = render(<ToolsPage />);
    expect(toolsMetadata.alternates).toEqual({ canonical: "/tools" });
    expect(sorted([...container.querySelectorAll("a.tools-library-item")].map((link) => link.getAttribute("href"))))
      .toEqual(sorted(publicTools.map((tool) => tool.href)));
    expect(brokenLinks(container)).toEqual([]);
    const footer = container.querySelector("footer.tm-art-footer");
    expect(footer?.getAttribute("data-tone")).toBe("light");
    expect(footer?.querySelector("img.tm-wheat-still")?.getAttribute("src")).toBe("/assets/footer-still-light.webp");
    expect(textOf(footer)).toContain("Tools run locally in your browser.");
  });

  it("files each tool once under a real category", () => {
    expect(new Set(publicTools.map((tool) => tool.href)).size).toBe(publicTools.length);
    expect(publicTools.filter((tool) => tool.featured).map((tool) => tool.name)).toEqual(["Invoice generator"]);
    for (const tool of publicTools) expect(toolCategories.map((category) => category.id)).toContain(tool.category);
  });

  it.each([
    ["markup", "all", ["/tools/profit-margin-calculator"]],
    ["  NET 30  ", "invoicing", ["/tools/invoice-due-date-calculator"]],
    ["receipt", "bookkeeping", ["/tools/expense-organiser"]],
    ["cash", "invoicing", []],
  ] as const)("matches %j in %s", (query, category, hrefs) => {
    expect(matchTools(query, category).map((tool) => tool.href)).toEqual(hrefs);
  });

  it("filters by task and search, and clearing the search keeps the task and returns focus", () => {
    render(<ToolLibrary />);
    expect(count()).toContain("12 tools");
    press(/GST & BAS/);
    expect(count()).toContain("3 tools");
    expect(results()).toEqual(matchTools("", "gst").map((tool) => tool.href));
    const search = screen.getByRole<HTMLInputElement>("searchbox", { name: "Find a tool" });
    type("Find a tool", "ABN");
    expect(count()).toContain("1 tool");
    press("Clear search");
    expect(search.value).toBe("");
    expect(document.activeElement).toBe(search);
    expect(screen.getByRole("button", { name: /GST & BAS/ }).getAttribute("aria-pressed")).toBe("true");
    expect(count()).toContain("3 tools");
    expect(screen.queryByRole("button", { name: "Clear search" })).toBeNull();
    press(/All tools/);
    type("Find a tool", "contribution");
    expect(results()).toEqual(["/tools/break-even-calculator"]);
  });

  it("offers a working reset when nothing matches", () => {
    render(<ToolLibrary />);
    type("Find a tool", "no-such-service-xyz");
    expect(screen.getByText("No matching tools.")).toBeTruthy();
    press("Show all tools");
    expect(results()).toHaveLength(publicTools.length);
    expect(document.activeElement).toBe(screen.getByRole("searchbox"));
  });
});

describe("calculators", () => {
  it("works out break-even units and says when the price can't reach it", () => {
    render(<BreakEvenCalculator />);
    expect(screen.getByText("75")).toBeTruthy();
    expect(screen.getByText("$9,000.00")).toBeTruthy();
    type("Selling price per unit, ex GST (AUD)", "80.00");
    expect(screen.getAllByText("Not reachable").length).toBeGreaterThan(0);
  });

  it("shows cash runway and the no-net-burn state", () => {
    const { container } = render(<CashRunwayCalculator />);
    expect(textOf(container.querySelector(".tools-result-total dd"))).toBe("6.0 months");
    type("Expected cash payments per month (AUD)", "6000.00");
    expect(screen.getByText("No net burn")).toBeTruthy();
  });

  it("compares profit, margin and markup", () => {
    const { container } = render(<ProfitMarginCalculator />);
    expect(screen.getByText("$40.00")).toBeTruthy();
    expect(screen.getAllByText("33.33%").length).toBeGreaterThan(0);
    expect(screen.getAllByText("50.00%").length).toBeGreaterThan(0);
    type("Selling price, excluding GST (AUD)", "160.00");
    expect(textOf(container.querySelector(".tools-result-list dd"))).toBe("$80.00");
  });

  it("finds an invoice due date across a leap day", () => {
    render(<InvoiceDueDateCalculator />);
    type("Invoice issue date", "2028-02-28");
    type("Payment terms (calendar days)", "30");
    expect(screen.getByText("Wednesday 29 March 2028")).toBeTruthy();
  });

  it("checks an ABN and points to the official register with a drawn arrow", () => {
    const { container } = render(<AbnChecker />);
    type("Australian business number (ABN)", "51 824 753 556");
    expect(screen.getByText("Valid format")).toBeTruthy();
    expect(screen.getByText("51 824 753 556")).toBeTruthy();
    const register = screen.getAllByRole("link", { name: /ABN Lookup/i })[0] as HTMLElement;
    expect(register.getAttribute("href")).toMatch(/^https:\/\/abr\.business\.gov\.au/);
    expect(container.querySelector("a.tools-external-link svg.tammy-link-arrow")).toBeTruthy();
  });

  it("updates G1, 1A and 1B for the chosen quarter", () => {
    const { container } = render(<BasWorkpaper />);
    const result = () => textOf(container.querySelector(".tools-calculator-result"));
    expect(result()).toContain("$22,000");
    expect(result()).toContain("$1,350");
    fireEvent.click(screen.getByRole("radio", { name: "Q2" }));
    expect(result()).toContain("28 Feb 2027");
    type("Taxable sales, including 10% GST (AUD)", "11000.00");
    expect(result()).toContain("$1,000");
  });

  it("counts, resets and prints the tax checklist", () => {
    const print = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<TaxReturnChecklist />);
    expect(screen.getByText(/0 of 8 checks reviewed/)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: /Confirm the income year/i }));
    expect(screen.getByText(/1 of 8 checks reviewed/)).toBeTruthy();
    press("Reset checks");
    expect(screen.getByText(/0 of 8 checks reviewed/)).toBeTruthy();
    press("Print checklist");
    expect(print).toHaveBeenCalledOnce();
    print.mockRestore();
  });
});

describe("invoice generator", () => {
  it("says nothing is wrong until a download is attempted, then names what is missing in plain words", () => {
    render(<InvoiceGenerator />);
    expect(screen.getByText(/Preview only. A PDF is generated after validation/)).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    press("Download invoice PDF");
    const alert = screen.getByRole("alert").textContent ?? "";
    expect(alert).toMatch(/^Add your business name, your ABN/);
    expect(alert).not.toMatch(/lines\[|is required/);
  });

  it("adds a line item", () => {
    render(<InvoiceGenerator />);
    const lines = within(screen.getByRole("region", { name: "Invoice line items" }));
    const before = lines.getAllByRole("row").length;
    press(/Add line item/);
    expect(lines.getAllByRole("row")).toHaveLength(before + 1);
  });
});
