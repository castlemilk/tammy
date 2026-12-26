import { readFileSync } from "node:fs";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CashFlowForecast } from "../components/cash-flow-forecast";

afterEach(cleanup);

const globalCss = readFileSync("app/globals.css", "utf8");
const headerCss = readFileSync("app/site-header.css", "utf8");
const zIndex = (css: string, selector: string) =>
  Number(new RegExp(`(?:^|\\n)${selector.replace(".", "\\.")}\\s*\\{[^}]*z-index:\\s*(\\d+)`).exec(css)?.[1]);

describe("Layout that jsdom cannot measure", () => {
  it("shows the focused skip link above the sticky header", () => {
    expect(zIndex(globalCss, ".skip-link")).toBeGreaterThan(zIndex(headerCss, ".site-header"));
  });

  it("keeps the start of the page clear of the sticky header after skipping", () => {
    expect(globalCss).toMatch(/main\[tabindex="-1"\]\s*\{[^}]*scroll-margin-top:\s*140px/);
  });

  it("lets the weekly table scroll inside its card instead of widening it", () => {
    render(<CashFlowForecast />);
    const region = screen.getByRole("region", { name: "Weekly forecast" });
    // A grid item that isn't itself a scroll area needs min-width 0 to be narrower than the table.
    expect(region.parentElement?.className.split(" ")).toContain("min-w-0");
  });
});
