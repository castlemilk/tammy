import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { metadata as homeMetadata } from "../app/page";
import { metadata as rootMetadata } from "../app/layout";
import { metadata as invoiceMetadata } from "../app/tools/invoice-generator/page";

const readPublic = (name: string) =>
  readFileSync(new URL("../public/" + name, import.meta.url), "utf8");

describe("Tammy public SEO and assets", () => {
  it("keeps the canonical origin consistent across the site map and robots", () => {
    const origin = "https://tammy.tax";
    const robots = readPublic("robots.txt");
    const sitemap = readPublic("sitemap.xml");
    expect(String(rootMetadata.metadataBase)).toBe(origin + "/");
    expect(robots).toContain(origin + "/sitemap.xml");
    expect(sitemap).toContain(origin + "/privacy");
    expect(sitemap).toContain(origin + "/support");
    expect(sitemap).not.toContain("/login");
  });

  it("links feed items to tammy.tax but keeps their former GUIDs so subscribers see no repeats", () => {
    const feed = readPublic("rss.xml");
    const links = [...feed.matchAll(/<item>[\s\S]*?<link>([^<]+)<\/link>/g)].map((m) => m[1]);
    const guids = [...feed.matchAll(/<guid isPermaLink="([^"]+)">([^<]+)<\/guid>/g)];
    expect(links.length).toBeGreaterThan(0);
    expect(guids).toHaveLength(links.length);
    links.forEach((link, index) => {
      expect(link.startsWith("https://tammy.tax/blog/")).toBe(true);
      const [, permalink, guid] = guids[index];
      // Changing a GUID makes feed readers show the post again as new.
      expect(permalink).toBe("false");
      expect(guid).toBe(link.replace("https://tammy.tax", "https://tammy-accounting.castlemilk.chatgpt.site"));
    });
  });

  it("describes real offline accounting capabilities without fictional marketing claims", () => {
    expect(homeMetadata.alternates?.canonical).toBe("/");
    expect(String(homeMetadata.description)).toMatch(/reconcile imported bank statements/i);
    const llms = readPublic("llms.txt");
    expect(llms).toMatch(/not automatic bank feeds/i);
    expect(llms).toMatch(/not ATO lodgement/i);
    expect(llms).not.toMatch(/\$\d+\/month/);
  });

  it("uses the invoice page’s own URL and description in share metadata", () => {
    expect(String(invoiceMetadata.openGraph?.url)).toBe("https://tammy.tax/tools/invoice-generator");
    expect(invoiceMetadata.openGraph).toMatchObject({
      description: invoiceMetadata.description,
      images: [{ url: new URL("https://tammy.tax/og.png") }],
    });
    expect(invoiceMetadata.twitter).toMatchObject({ description: invoiceMetadata.description });
  });

  it("ships the declared square raster favicon and Apple touch icon", () => {
    for (const [name, size] of [["favicon-96.png", 96], ["apple-touch-icon.png", 180]] as const) {
      const bytes = readFileSync(new URL("../public/" + name, import.meta.url));
      expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
      expect(bytes.readUInt32BE(16)).toBe(size);
      expect(bytes.readUInt32BE(20)).toBe(size);
    }
    const ico = readFileSync("public/favicon.ico");
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(3);
    const sizes = Array.from({ length: 3 }, (_, index) => {
      const offset = 6 + index * 16;
      expect(ico[offset]).toBe(ico[offset + 1]);
      return ico[offset];
    });
    expect(sizes.sort((left, right) => left - right)).toEqual([16, 32, 48]);
  });

  it("ships accessible, local vector artwork", () => {
    for (const name of ["contour-lines", "engraved-mountain", "desktop", "journals",
      "privacy", "source-document", "review", "reconciliation", "invoices", "gst-bas"]) {
      const contents = readPublic("assets/" + name + ".svg");
      expect(contents).toMatch(/<svg[\s>]/);
      expect(contents).toContain("viewBox=");
    }
  });
});
