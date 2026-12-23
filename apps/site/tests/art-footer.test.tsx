import { readFileSync, statSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Home from "../app/page";
import ToolsPage from "../app/tools/page";

afterEach(cleanup);

const TONES = ["dark", "light"] as const;

describe("Site footer with Plate 02", () => {
  it("sets the landing links in the sky over the dark wheat field", () => {
    const { container } = render(<Home />);
    const footer = container.querySelector("footer.tm-art-footer");
    expect(footer?.getAttribute("data-tone")).toBe("dark");
    const nav = within(screen.getByRole("navigation", { name: "Footer navigation" }));
    expect(nav.getByRole("link", { name: "How it works" }).getAttribute("href")).toBe("#workflow");
    expect(footer?.textContent).toContain("Examples on this page are synthetic.");
    expect(footer?.textContent).toContain("Every figure stays on your Mac.");

    // The page ships the still. The moving field and its control wait until they can run.
    const scene = footer?.querySelector(".tm-wheat");
    expect(scene?.getAttribute("aria-hidden")).toBe("true");
    expect(scene?.hasAttribute("data-live")).toBe(false);
    const still = scene?.querySelector("img.tm-wheat-still");
    expect(still?.getAttribute("src")).toBe("/assets/footer-still-dark.webp");
    expect(still?.getAttribute("alt")).toBe("");
    expect(footer?.querySelector("video")).toBeNull();
    expect(footer?.querySelector("button")).toBeNull();
  });

  it("gives the tools pages the light field and their own small print", () => {
    const { container } = render(<ToolsPage />);
    const footer = container.querySelector("footer.tm-art-footer");
    expect(footer?.getAttribute("data-tone")).toBe("light");
    expect(footer?.querySelector("img.tm-wheat-still")?.getAttribute("src")).toBe("/assets/footer-still-light.webp");
    expect(footer?.textContent).toContain("Tools run locally in your browser.");
    const nav = within(screen.getByRole("navigation", { name: "Footer navigation" }));
    expect(nav.getByRole("link", { name: "How it works" }).getAttribute("href")).toBe("/#workflow");
    expect(nav.getByRole("link", { name: "All free tools" }).getAttribute("href")).toBe("/tools");
  });

  it("ships small pictures and keeps the still for reduced motion", () => {
    for (const tone of TONES) {
      let total = 0;
      for (const part of ["still", "field", "key"]) {
        const picture = readFileSync(`public/assets/footer-${part}-${tone}.webp`);
        expect(picture.subarray(0, 4).toString("latin1")).toBe("RIFF");
        expect(picture.subarray(8, 12).toString("latin1")).toBe("WEBP");
        total += picture.length;
      }
      expect(statSync(`public/assets/footer-still-${tone}.webp`).size).toBeLessThan(120_000);
      expect(total).toBeLessThan(340_000);
    }
    const css = readFileSync("app/instrument.css", "utf8");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.tm-wheat-canvas,\s*\.tm-wheat-hold \{\s*display: none !important;/,
    );
    expect(css).toContain(':not([src^="/assets/footer-"])');
  });
});
