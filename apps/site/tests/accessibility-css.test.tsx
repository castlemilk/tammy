import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const brandCss = readFileSync("app/site-brand.css", "utf8");
const headerCss = readFileSync("app/site-header.css", "utf8");

describe("public site accessibility CSS", () => {
  it("keeps the wordmark home link at least 44px tall", () => {
    expect(brandCss).toMatch(/\.tammy-brand\s*\{[^}]*min-height:\s*44px/);
  });

  it("keeps every header and section-bar link a comfortable target", () => {
    expect(headerCss).toMatch(/\.site-header-nav a\s*\{[^}]*min-height:\s*40px/);
    expect(headerCss).toMatch(/\.site-subnav a\s*\{[^}]*min-height:\s*44px/);
  });
});
