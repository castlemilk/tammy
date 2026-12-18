import { readFileSync, statSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import Home from "../app/page";
import ToolsPage from "../app/tools/page";

afterEach(cleanup);

const MEDIA = ["footer-art-dark", "footer-art-light"] as const;

describe("Site footer with Plate 01", () => {
  it("sets the landing links over the dark salt lake loop", () => {
    const { container } = render(<Home />);
    const footer = container.querySelector("footer.tm-art-footer");
    expect(footer?.getAttribute("data-tone")).toBe("dark");
    const nav = within(screen.getByRole("navigation", { name: "Footer navigation" }));
    expect(nav.getByRole("link", { name: "How it works" }).getAttribute("href")).toBe("#workflow");
    expect(footer?.textContent).toContain("Examples on this page are synthetic.");
    expect(footer?.textContent).toContain("Every figure stays on your Mac.");

    const scene = footer?.querySelector(".tm-art-footer-scene");
    expect(scene?.getAttribute("aria-hidden")).toBe("true");
    const video = scene?.querySelector("video");
    expect(video?.muted).toBe(true);
    expect(video?.hasAttribute("loop")).toBe(true);
    expect(video?.getAttribute("poster")).toBe("/assets/footer-art-dark-still.webp");
    expect([...(video?.querySelectorAll("source") ?? [])].map((source) => source.getAttribute("src")))
      .toEqual(["/assets/footer-art-dark.webm", "/assets/footer-art-dark.mp4"]);
    expect(scene?.querySelector("img.tm-art-footer-still")?.getAttribute("alt")).toBe("");
  });

  it("gives the tools pages the light plate and their own small print", () => {
    const { container } = render(<ToolsPage />);
    const footer = container.querySelector("footer.tm-art-footer");
    expect(footer?.getAttribute("data-tone")).toBe("light");
    expect(footer?.textContent).toContain("Tools run locally in your browser.");
    const nav = within(screen.getByRole("navigation", { name: "Footer navigation" }));
    expect(nav.getByRole("link", { name: "How it works" }).getAttribute("href")).toBe("/#workflow");
    expect(nav.getByRole("link", { name: "All free tools" }).getAttribute("href")).toBe("/tools");
  });

  it("ships small media and swaps to the still for reduced motion", () => {
    for (const name of MEDIA) {
      const still = readFileSync(`public/assets/${name}-still.webp`);
      expect(still.subarray(0, 4).toString("latin1")).toBe("RIFF");
      expect(still.subarray(8, 12).toString("latin1")).toBe("WEBP");
      expect(still.length).toBeLessThan(120_000);
      // Twelve seconds of slow motion at 1536x1000; each loop stays under 640 KB.
      expect(statSync(`public/assets/${name}.webm`).size).toBeLessThan(640_000);
      expect(statSync(`public/assets/${name}.mp4`).size).toBeLessThan(640_000);
    }
    const css = readFileSync("app/instrument.css", "utf8");
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\.tm-art-footer-motion \{\s*display: none !important;/,
    );
    expect(css).toContain(':not([src^="/assets/footer-"])');
  });
});
