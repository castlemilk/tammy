// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = (name: string) => readFileSync(name, "utf8");

/** jsdom has no layout, so these accessibility rules are held in the stylesheets themselves. */
describe("accessibility rules", () => {
  it.each([
    ["app/site-brand.css", ".tammy-brand", 44],
    ["app/site-header.css", ".site-header-nav a", 40],
    ["app/site-header.css", ".site-subnav a", 44],
  ])("%s keeps %s at least %d px tall", (file, selector, height) => {
    const rule = new RegExp(`${selector.replaceAll(".", "\\.")}\\s*\\{[^}]*min-height:\\s*(\\d+)px`).exec(css(file));
    expect(Number(rule?.[1])).toBeGreaterThanOrEqual(height);
  });

  it.each(["app/tools/library.css", "components/gamma/segmented-control.css"])("%s shows focus and honours reduced motion", (file) => {
    expect(css(file)).toContain(":focus-visible");
    expect(css(file)).toContain("prefers-reduced-motion: reduce");
    expect(css(file)).not.toContain("transition: all");
  });

  it("replaces the moving footer with its still for reduced motion", () => {
    expect(css("app/instrument.css")).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.tm-wheat-canvas,\s*\.tm-wheat-hold \{\s*display: none !important;/,
    );
  });
});
