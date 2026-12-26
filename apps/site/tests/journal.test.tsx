import type { Metadata } from "next";
import type { ComponentType } from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import BlogIndex, { metadata as indexMetadata } from "../app/blog/page";
import GuidesPage, { metadata as guidesMetadata } from "../app/guides/page";
import InvoiceGuide, { metadata as invoiceGuideMetadata } from "../app/guides/australian-tax-invoice-checklist/page";
import GstGuide, { metadata as gstGuideMetadata } from "../app/guides/gst-inclusive-vs-exclusive/page";
import { blogPath, blogPosts } from "../lib/blog/posts";
import { brokenLinks, sorted, structuredData, textOf, webpSize } from "./support/site";

afterEach(cleanup);

async function article(slug: string) {
  const { default: Page, metadata } = await import(`../app/blog/${slug}/page.tsx`) as { default: ComponentType; metadata: Metadata };
  return { page: render(<Page />).container, metadata };
}

// scripts/seo-check.mjs already holds every route to the sitemap, feed and llms.txt, and
// scripts/editorial-lint.mjs holds every MDX source to its sources, figures and tool link.
describe("Tammy Journal", () => {
  it.each(blogPosts.map((post) => [post.slug, post] as const))("publishes %s complete", async (slug, post) => {
    const { page, metadata } = await article(slug);
    expect([...page.querySelectorAll("h1")].map(textOf)).toEqual([post.title]);
    expect(metadata.alternates).toEqual({ canonical: blogPath(post) });
    expect(structuredData(page)).toContainEqual(expect.objectContaining({
      "@type": "BlogPosting", headline: post.title, datePublished: post.publishedAt,
    }));

    const story = page.querySelector(".blog-story-copy") as HTMLElement;
    const sections = [...story.querySelectorAll("section[id], h2[id]")].map((node) => node.id);
    expect(post.toc.length).toBeGreaterThanOrEqual(3);
    expect(sections).toEqual(post.toc.map((entry) => entry.id));
    expect(brokenLinks(page)).toEqual([]);

    const pictures = [...page.querySelectorAll<HTMLImageElement>(".blog-story-article img")];
    expect(pictures[0]?.getAttribute("src")).toBe(post.cover);
    for (const picture of pictures) {
      expect(picture.alt.length, picture.outerHTML).toBeGreaterThan(30);
      expect(webpSize(picture.getAttribute("src") as string)).toBeLessThan(200_000);
    }
  });

  it("leads with the newest story and links every other one with its picture", () => {
    const { container } = render(<BlogIndex />);
    expect(indexMetadata.alternates).toEqual({ canonical: "/blog", types: { "application/rss+xml": "/rss.xml" } });
    expect(new Set(blogPosts.map(blogPath)).size).toBe(blogPosts.length);
    const dates = blogPosts.map((post) => post.publishedAt);
    expect(dates).toEqual(sorted(dates).reverse());
    expect(textOf(container.querySelector(".blog-feature h2"))).toBe(blogPosts[0]?.title);
    expect(container.querySelector(".blog-feature-hero-art")?.getAttribute("src")).toBe(blogPosts[0]?.cover);
    const archive = [...container.querySelectorAll(".blog-archive-item")];
    expect(archive.map((item) => [item.getAttribute("href"), item.querySelector("img")?.getAttribute("src")]))
      .toEqual(blogPosts.slice(1).map((post) => [blogPath(post), post.cover]));
  });
});

describe("worked figures printed in the articles", () => {
  it("nets the BAS example to $1,350", async () => {
    const { page } = await article("simpler-bas-g1-1a-1b-explained");
    const rows = [...page.querySelectorAll(".blog-data-table tbody tr")].map(textOf);
    for (const [label, amount] of [["G1", "$22,000"], ["1A", "$2,000"], ["1B", "$650"], ["Difference", "$1,350"]] as const)
      expect(rows.some((row) => row.includes(label) && row.includes(amount)), label).toBe(true);
  });

  it("leaves the $40 the bank reconciliation has to explain", async () => {
    const { page } = await article("bank-statement-reconciliation-steps");
    const last = textOf(page.querySelector(".blog-data-table tbody tr:last-child"));
    expect(last).toContain("$10,650.00");
    expect(last).toContain("$10,690.00");
    expect(textOf(page)).toContain("$40");
  });

  it("carries the scenario, journal and checklist instruments with their totals", async () => {
    const gst = await article("which-quarter-gets-the-gst");
    expect(gst.page.querySelector(".tammy-mdx-scenarios")).toBeTruthy();
    expect(textOf(gst.page)).toContain("$1,100");
    const deposits = await article("not-every-bank-deposit-is-sales");
    expect(textOf(deposits.page.querySelector(".tammy-mdx-journal-entry tfoot"))).toContain("$8,700.00");
    const close = await article("the-month-end-review-that-found-220");
    expect(close.page.querySelector(".tammy-mdx-review")).toBeTruthy();
    for (const amount of ["$15,000", "$14,780"]) expect(textOf(close.page)).toContain(amount);
  });
});

describe("guides", () => {
  it.each([
    ["/guides", "Useful notes", [], GuidesPage, guidesMetadata],
    ["/guides/australian-tax-invoice-checklist", "tax invoice", ["$1,000, including GST", "ATO GSTR 2013/1"], InvoiceGuide, invoiceGuideMetadata],
    ["/guides/gst-inclusive-vs-exclusive", "Inclusive, exclusive", ["one-eleventh"], GstGuide, gstGuideMetadata],
  ] as const)("renders %s with working links", (path, heading, facts, Page, metadata) => {
    const { container } = render(<Page />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(heading);
    for (const fact of facts) expect(textOf(container)).toContain(fact);
    expect(brokenLinks(container)).toEqual([]);
    expect(metadata.alternates).toEqual({ canonical: path });
  });
});
