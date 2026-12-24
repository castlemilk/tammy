import { readFileSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Home from "../app/page";
import { AbnChecker } from "../components/abn-checker";
import { BasWorkpaper } from "../components/bas-workpaper";
import { ToolsShell } from "../components/tools-shell";

afterEach(cleanup);

const brandCss = readFileSync("app/site-brand.css", "utf8");
const headerCss = readFileSync("app/site-header.css", "utf8");

describe("public site accessibility CSS", () => {
  it("keeps the wordmark home link at least 44px tall", () => {
    expect(brandCss).toMatch(/\.tammy-brand\s*\{[^}]*min-height:\s*44px/);
  });

  it.each([
    ["landing page", <Home key="home" />],
    ["tools, guides, Journal and help pages", <ToolsShell key="shell"><h1>Page</h1></ToolsShell>],
  ])("moves keyboard focus into the content from the skip link: %s", (_, page) => {
    const { container } = render(page);
    const skip = container.querySelector<HTMLAnchorElement>("a.skip-link");
    const target = container.querySelector<HTMLElement>(skip?.getAttribute("href") ?? "");
    expect(target?.tagName).toBe("MAIN");
    target?.focus();
    expect(document.activeElement).toBe(target);
  });

  it("draws external-link arrows instead of relying on a font to have them", () => {
    for (const tool of [<AbnChecker key="abn" />, <BasWorkpaper key="bas" />]) {
      const { container } = render(tool);
      const link = container.querySelector("a.tools-external-link");
      expect(link?.querySelector("svg.tammy-link-arrow")).toBeTruthy();
      expect(container.textContent).not.toContain("↗");
    }
  });

  it("keeps every header and section-bar link a comfortable target", () => {
    expect(headerCss).toMatch(/\.site-header-nav a\s*\{[^}]*min-height:\s*40px/);
    expect(headerCss).toMatch(/\.site-subnav a\s*\{[^}]*min-height:\s*44px/);
  });
});
