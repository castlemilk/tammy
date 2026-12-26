// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { metadata as rootMetadata } from "../app/layout";
import { metadata as invoiceMetadata } from "../app/tools/invoice-generator/page";
import { publicTools } from "../lib/tool-library";
import { webpSize } from "./support/site";

const readPublic = (name: string) => readFileSync("public/" + name, "utf8");
const ORIGIN = "https://tammy.tax";

// scripts/seo-check.mjs covers the sitemap, robots.txt, llms.txt and feed route by route.
describe("search and share files", () => {
  it("uses one canonical origin and the page's own details in share metadata", () => {
    expect(String(rootMetadata.metadataBase)).toBe(ORIGIN + "/");
    expect(invoiceMetadata.openGraph).toMatchObject({
      url: new URL(ORIGIN + "/tools/invoice-generator"),
      description: invoiceMetadata.description,
      images: [{ url: new URL(ORIGIN + "/og.png") }],
    });
    expect(invoiceMetadata.twitter).toMatchObject({ description: invoiceMetadata.description });
  });

  it("links feed items to tammy.tax but keeps their former GUIDs so subscribers see no repeats", () => {
    const items = [...readPublic("rss.xml").matchAll(/<item>[\s\S]*?<\/item>/g)].map(([item]) => ({
      link: /<link>([^<]+)<\/link>/.exec(item)?.[1],
      guid: /<guid isPermaLink="false">([^<]+)<\/guid>/.exec(item)?.[1],
    }));
    expect(items.length).toBeGreaterThan(0);
    for (const { link, guid } of items) {
      expect(link).toMatch(/^https:\/\/tammy\.tax\/blog\//);
      // Changing a GUID makes feed readers show the post again as new.
      expect(guid).toBe(link?.replace(ORIGIN, "https://tammy-accounting.castlemilk.chatgpt.site"));
    }
  });

  it("tells language models what Tammy does not do", () => {
    const llms = readPublic("llms.txt");
    expect(llms).toMatch(/not automatic bank feeds/i);
    expect(llms).toMatch(/not ATO lodgement/i);
    expect(llms).not.toMatch(/\$\d+\/month/);
  });
});

describe("pictures", () => {
  it.each([["favicon-96.png", 96], ["apple-touch-icon.png", 180]] as const)("ships %s square at %d px", (name, size) => {
    const bytes = readFileSync("public/" + name);
    expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([size, size]);
  });

  it("ships a favicon.ico with square 16, 32 and 48 px pictures", () => {
    const ico = readFileSync("public/favicon.ico");
    expect([ico.readUInt16LE(2), ico.readUInt16LE(4)]).toEqual([1, 3]);
    const sizes = [0, 1, 2].map((index) => [ico[6 + index * 16], ico[7 + index * 16]]);
    expect(sizes.sort(([a = 0], [b = 0]) => a - b)).toEqual([[16, 16], [32, 32], [48, 48]]);
  });

  it("keeps every vector scalable, self-contained and free of scripts, and every tool icon present", () => {
    const vectors = readdirSync("public/assets").filter((name) => name.endsWith(".svg"));
    for (const tool of publicTools) expect(vectors).toContain(tool.icon + ".svg");
    for (const name of vectors) {
      const svg = readPublic("assets/" + name);
      expect(svg, name).toMatch(/<svg\b[^>]*viewBox=/);
      expect(svg, name).not.toMatch(/<script|<foreignObject|(?:href|src)="https?:/i);
    }
  });

  it("keeps the footer pictures small", () => {
    for (const tone of ["dark", "light"]) {
      const [still, field, key] = ["still", "field", "key"].map((part) => webpSize(`/assets/footer-${part}-${tone}.webp`)) as [number, number, number];
      expect(still).toBeLessThan(120_000);
      expect(still + field + key).toBeLessThan(340_000);
    }
  });
});
