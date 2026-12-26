import { cleanup, isInaccessible, render, within } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { metadata as rootMetadata } from "../app/layout";
import Home, { metadata } from "../app/page";
import { publicContent } from "../content/public-content.generated";
import { blogPath, blogPosts } from "../lib/blog/posts";
import { australianDate } from "../lib/tools/calculations";
import { publicTools } from "../lib/tool-library";
import { brokenLinks, sorted, structuredData, textOf } from "./support/site";

/*
 * The home page is about 3,500 elements. Render it once: these tests only read it.
 * Look sections up in the DOM and use role queries inside them, because a role query
 * over the whole page is slow enough to time out on a busy machine.
 */
let page: HTMLElement;
let text: string;
beforeAll(() => {
  page = render(<Home />).container;
  text = textOf(page);
});
afterAll(cleanup);

function region(name: string | RegExp): HTMLElement {
  const found = [...page.querySelectorAll<HTMLElement>("section, nav")].filter((node) => {
    const label = node.getAttribute("aria-label")
      ?? textOf(page.querySelector(`#${node.getAttribute("aria-labelledby")}`));
    return typeof name === "string" ? label === name : name.test(label);
  });
  expect(found, String(name)).toHaveLength(1);
  return found[0] as HTMLElement;
}
const hrefs = (node: Element, prefix: string) =>
  [...node.querySelectorAll("a")].map((link) => link.getAttribute("href") ?? "").filter((href) => href.startsWith(prefix));

describe("what the home page claims", () => {
  // scripts/check-public-site.mjs records tammy.tax as App Store evidence only when "/" states
  // the first five and none of the first four forbidden ones. Keep them in step.
  it.each([
    /Gamma Systems Pty Ltd/i,
    /macOS 14/i,
    /arm64/i,
    /preparation-only/i,
    /not lodged/i,
    /macOS 14 or later, Apple silicon/i,
    /BAS drafts, not lodgement/,
    /Automatic bank feeds and bank-account syncing are not part/i,
    /explicit issue action posts receivables, income and GST/i,
    /does not email the invoice or collect payment/i,
    /There is no Tammy cloud workspace/i,
  ])("states %s", (claim) => expect(text).toMatch(claim));

  it.each([
    /\bTODO\b/i,
    /lorem ipsum/i,
    /TestFlight/i,
    /lodges? with the ATO/i,
    /company (?:EOFY|tax return)/i,
    /does not[^.]*post a receivable/i,
    /download for mac|get started for free/i,
  ])("never says %s", (claim) => expect(text).not.toMatch(claim));

  it("describes offline accounting in its title and description without promising tax returns", () => {
    expect(rootMetadata.title).toBe(publicContent.identity.appStoreName);
    expect(publicContent.identity.appStoreName).toBe("Tammy Accounting");
    expect(metadata.alternates?.canonical).toBe("/");
    expect(String(metadata.description)).toMatch(/reconcile imported bank statements/i);
    expect(String(rootMetadata.description)).not.toMatch(/tax return preparation/i);
  });

  it("states availability in the hero, outside any closed disclosure", () => {
    const hero = within(region(/Your books\.\s*On your Mac\./));
    const availability = hero.getByText("In development. Public Mac download not yet available.");
    expect(isInaccessible(availability)).toBe(false);
    expect(availability.closest("details:not([open])")).toBeNull();
  });

  it("separates browser PDFs from the native ledger", () => {
    const feature = [...page.querySelectorAll("article")].find((node) => textOf(node.querySelector("h3")) === "Customer invoicing") as HTMLElement;
    expect(hrefs(feature, "/tools/")).toEqual(["/tools/invoice-generator"]);
    expect(textOf(feature)).toContain("Issue to the local ledger; export a customer PDF");
    const boundary = within(feature).getByText("Creates a PDF independently of your Mac workspace.");
    expect(isInaccessible(boundary)).toBe(false);
    expect(boundary.closest("details:not([open])")).toBeNull();
  });
});

describe("where the home page leads", () => {
  it("has no dead same-origin or fragment link, and reaches the privacy, support and enquiry routes", () => {
    expect(brokenLinks(page)).toEqual([]);
    for (const route of ["/", "/privacy", "/support"]) expect(hrefs(page, route)).toContain(route);
    expect(hrefs(page, "mailto:").length).toBeGreaterThan(0);
  });

  it("lists every tool and four different Journal stories", () => {
    expect(sorted(hrefs(region("Free business tools"), "/tools/"))).toEqual(sorted(publicTools.map((tool) => tool.href)));
    const stories = hrefs(region("The Tammy Journal"), "/blog/");
    expect(new Set(stories).size).toBe(4);
    for (const story of stories) expect(blogPosts.map(blogPath)).toContain(story);
  });

  it("gives every tool a worked answer computed by its own function", () => {
    const answers = new Map([...page.querySelectorAll(".lp-tools-answer")].map((node) => [
      node.closest("li")?.querySelector("a")?.getAttribute("href"), textOf(node),
    ]));
    expect(sorted(answers.keys())).toEqual(sorted(publicTools.map((tool) => tool.href)));
    for (const answer of answers.values()) expect(answer).not.toBe("");
    expect(answers.get("/tools/gst-calculator")).toContain("$110.00 includes $10.00 GST");
    expect(answers.get("/tools/abn-checker")).toContain("51 824 753 556 passes the checksum");
    expect(answers.get("/tools/invoice-due-date-calculator")).toContain(australianDate("2026-11-17"));
    expect(answers.get("/tools/break-even-calculator")).toContain("75 units cover $3,000.00");
    expect(answers.get("/tools/profit-margin-calculator")).toContain("$40.00 profit");
    expect(answers.get("/tools/bas-workpaper")).toMatch(/G1 \$22,000.*1A \$2,000.*1B \$650/);
    expect(answers.get("/tools/invoice-generator")).toContain("$198.00");
    expect(answers.get("/tools/quote-generator")).toContain("$280.50");
  });
});

describe("home page structure", () => {
  it("has primary and footer navigation, and a skip link that moves focus to the content", () => {
    region("Primary navigation");
    region("Footer navigation");
    const target = page.querySelector<HTMLElement>(page.querySelector("a.skip-link")?.getAttribute("href") ?? "");
    expect(target?.tagName).toBe("MAIN");
    target?.focus();
    expect(document.activeElement).toBe(target);
  });

  it("pairs each hero screen with one panel and starts on the trial balance", () => {
    const radios = [...page.querySelectorAll<HTMLInputElement>('input[name="lp-hero-screen"]')];
    expect(radios.filter((radio) => radio.checked).map((radio) => radio.value)).toEqual(["trial-balance"]);
    const panels = [...page.querySelectorAll(".lp-hero-panel")].map((panel) => panel.getAttribute("data-panel"));
    expect(sorted(panels)).toEqual(sorted(radios.map((radio) => radio.value)));
  });

  it("keeps ids unique, ARIA references resolvable and nothing hidden in the server markup", () => {
    const ids = [...page.querySelectorAll("[id]")].map((node) => node.id);
    const known = new Set(ids);
    expect(known.size).toBe(ids.length);
    for (const attribute of ["aria-labelledby", "aria-describedby", "aria-controls", "for", "form"])
      for (const node of page.querySelectorAll(`[${attribute}]`))
        for (const id of (node.getAttribute(attribute) ?? "").split(/\s+/)) expect(known.has(id), `${attribute}="${id}"`).toBe(true);
    expect(page.querySelector("[hidden]")).toBeNull();
    expect(page.querySelector('[data-scene]:not([data-scene=""]), [data-play="armed"], [data-phase="armed"]')).toBeNull();
  });

  it("publishes structured data whose answers match the visible ones", () => {
    const blocks = structuredData(page);
    expect(blocks.map((block) => block["@type"])).toEqual(["SoftwareApplication", "WebSite", "FAQPage"]);
    const visible = [...page.querySelectorAll(".lp-answers-item")].map((item) => ({
      name: item.querySelector("summary")?.textContent,
      text: item.querySelector(".lp-answers-a")?.textContent,
    }));
    expect(visible.map((entry) => entry.name)).toContain("Can Tammy lodge my BAS with the ATO?");
    expect(blocks[2].mainEntity.map((entry: { name: string; acceptedAnswer: { text: string } }) => ({ name: entry.name, text: entry.acceptedAnswer.text }))).toEqual(visible);
  });

  it("ships the still footer picture, and its moving field and controls only once they can run", () => {
    const footer = page.querySelector("footer.tm-art-footer");
    expect(footer?.getAttribute("data-tone")).toBe("dark");
    const scene = footer?.querySelector(".tm-wheat");
    expect(scene?.getAttribute("aria-hidden")).toBe("true");
    expect(scene?.hasAttribute("data-live")).toBe(false);
    const still = scene?.querySelector("img.tm-wheat-still");
    expect(still?.getAttribute("src")).toBe("/assets/footer-still-dark.webp");
    expect(still?.getAttribute("alt")).toBe("");
    expect(footer?.querySelector("video, button")).toBeNull();
  });

  it("stays inside its markup budget", () => {
    // 3,470 elements when this was written. The hero's nine panels and the five
    // workflow windows are most of it; raise the budget deliberately, not by drift.
    expect(page.querySelectorAll("*").length).toBeLessThan(3800);
  });
});
