import { expect, type Page, test } from "@playwright/test";

const widths = [320, 360, 390, 500];

/**
 * Names the words and controls that a visitor can't bring into view by scrolling. The site clips
 * sideways overflow at the page's edge, so a table or button that is too wide doesn't make the page
 * scroll: its right-hand side just disappears.
 */
async function cutOff(page: Page) {
  return await page.evaluate(() => {
    /** How far `right` stays out of view after scrolling every scroll area around it fully. */
    const hiddenBy = (right: number, within: Element) => {
      let hidden = 0;
      for (let box: Element | null = within; box !== null; box = box.parentElement) {
        const { overflowX, textOverflow } = getComputedStyle(box);
        if (overflowX === "visible") continue;
        // Content for screen readers alone sits in a box one pixel wide; an ellipsis says it cuts.
        if (box.clientWidth <= 1 || textOverflow === "ellipsis") return 0;
        const edge = box.getBoundingClientRect().right;
        if (/auto|scroll/.test(overflowX))
          right -= box.scrollWidth - box.clientWidth - box.scrollLeft;
        hidden = Math.max(hidden, right - edge);
        right = Math.min(right, edge);
      }
      return Math.max(hidden, right - document.documentElement.clientWidth);
    };
    const shown = (element: Element) =>
      element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
      element.closest('[aria-hidden="true"], [role="img"], .skip-link') === null;

    const found: string[] = [];
    const check = (name: string, right: number, within: Element) => {
      const hidden = hiddenBy(right, within);
      if (hidden > 1) found.push(`${name.trim().slice(0, 60)}: ${Math.round(hidden)}px cut off`);
    };
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      const { data, parentElement } = words.currentNode as Text;
      if (data.trim() === "" || parentElement === null || !shown(parentElement)) continue;
      const range = document.createRange();
      range.selectNodeContents(words.currentNode);
      check(data, range.getBoundingClientRect().right, parentElement);
    }
    for (const control of document.querySelectorAll("button, input, select, textarea")) {
      if (!shown(control) || control.parentElement === null) continue;
      const name = control.getAttribute("aria-label") ?? control.id ?? control.textContent;
      check(
        `<${control.tagName.toLowerCase()} ${name}>`,
        control.getBoundingClientRect().right,
        control.parentElement,
      );
    }
    return found;
  });
}

for (const width of widths) {
  test.describe(`${width}px wide`, () => {
    test.use({ viewport: { width, height: 800 } });

    test("nothing on any page is cut off at the side", async ({ page, request }) => {
      test.setTimeout(180_000);
      const sitemap = await (await request.get("/sitemap.xml")).text();
      const paths = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
        (match) => new URL(match[1] as string).pathname,
      );
      expect(paths.length).toBeGreaterThan(30);
      const found: Record<string, string[]> = {};
      for (const path of paths) {
        await page.goto(path);
        const missing = await cutOff(page);
        if (missing.length > 0) found[path] = missing;
      }
      expect(found).toEqual({});
    });

    test("the weekly cash forecast scrolls to its last column", async ({ page }) => {
      await page.goto("/tools/cash-flow-forecast");
      const table = page.getByRole("region", { name: "Weekly forecast" });
      await table.hover();
      await page.mouse.wheel(2_000, 0);
      await expect(table.getByRole("columnheader").last()).toBeInViewport({ ratio: 0.95 });
      expect(await cutOff(page)).toEqual([]);
    });

    test("the first Tab shows the skip link above the header", async ({ page }) => {
      await page.goto("/tools/cash-flow-forecast");
      await page.keyboard.press("Tab");
      const link = page.getByRole("link", { name: "Skip to content" });
      await expect(link).toBeFocused();
      await expect(link).toBeInViewport({ ratio: 1 });
      // A trial click fails when something else covers the link.
      await link.click({ trial: true });
      await page.keyboard.press("Enter");
      await expect(page.locator("main")).toBeFocused();
    });
  });
}
