import { existsSync, readFileSync } from "node:fs";

/** Visible text with runs of whitespace collapsed, so assertions don't depend on markup. */
export const textOf = (node: Element | null | undefined) => (node?.textContent ?? "").replace(/\s+/g, " ").trim();

/** Same-origin links and fragments on a rendered page that lead nowhere. */
export function brokenLinks(page: Element): string[] {
  const ids = new Set([...page.querySelectorAll("[id]")].map((node) => node.id));
  return [...page.querySelectorAll("a[href]")]
    .map((link) => link.getAttribute("href") as string)
    .filter((href) => {
      if (href.startsWith("#")) return !ids.has(decodeURIComponent(href.slice(1)));
      if (!href.startsWith("/")) return false;
      const path = href.split(/[?#]/)[0] as string;
      return !existsSync(`app${path === "/" ? "" : path}/page.tsx`) && !existsSync(`public${path}`);
    });
}

/** The page's JSON-LD blocks, parsed. */
export const structuredData = (page: Element) =>
  [...page.querySelectorAll('script[type="application/ld+json"]')].map((node) => JSON.parse(node.textContent ?? "{}"));

export function webpSize(path: string): number {
  const bytes = readFileSync(`public${path}`);
  if (bytes.toString("latin1", 0, 4) !== "RIFF" || bytes.toString("latin1", 8, 12) !== "WEBP")
    throw new Error(`${path} is not a WebP picture`);
  return bytes.length;
}

/** Sorted copy, for comparing lists whose order doesn't matter but whose repeats do. */
export const sorted = (values: Iterable<string | null | undefined>) =>
  [...values].map(String).sort((left, right) => left.localeCompare(right));
