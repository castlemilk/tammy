import { readFileSync } from "node:fs";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { PayCalculator } from "../components/pay-calculator";
import { SoleTraderTaxCalculator } from "../components/sole-trader-tax-calculator";

/**
 * The finished site doesn't load the tools' stylesheets in the order layout.tsx imports them: tools.css is shared with
 * the Journal and guides, so it's built as a file of its own and loads last. A calculator's rule that only ties with a
 * shared one would therefore lose on tammy.tax while looking right in development. So it has to win outright.
 */
const SHARED = ["app/tools/tools.css", "app/tools/gamma-theme.css", "components/gamma/segmented-control.css"];
const PAY = "app/tools/pay-calculator/pay.css";
const SOLE = "app/tools/sole-trader-tax-calculator/sole.css";

type Weight = readonly [number, number, number];
type Rule = { selector: string; weight: Weight; style: CSSStyleDeclaration };

/** Splits on commas that aren't inside brackets. */
function parts(list: string) {
  const found = [""];
  let depth = 0;
  for (const letter of list) {
    if (letter === "," && depth === 0) { found.push(""); continue; }
    if ("([".includes(letter)) depth += 1;
    if (")]".includes(letter)) depth -= 1;
    found[found.length - 1] += letter;
  }
  return found.map((part) => part.trim());
}
const compare = (a: Weight, b: Weight) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** Specificity of one selector. :is(), :not() and :has() count as the heaviest selector inside them. */
function weigh(selector: string): Weight {
  const inside: Weight[] = [];
  let rest = selector;
  for (let match = /:(is|not|has|where)\(((?:[^()]|\([^()]*\))*)\)/.exec(rest); match; match = /:(is|not|has|where)\(((?:[^()]|\([^()]*\))*)\)/.exec(rest)) {
    if (match[1] !== "where") inside.push(parts(match[2]!).map(weigh).toSorted(compare).at(-1)!);
    rest = rest.replace(match[0], "");
  }
  const count = (pattern: RegExp) => { const found = rest.match(pattern)?.length ?? 0; rest = rest.replace(pattern, " "); return found; };
  const own: Weight = [count(/#[\w-]+/g), 0, count(/::[\w-]+/g)];
  const classes = count(/\[[^\]]*\]|\.[\w-]+|:[\w-]+(?:\([^)]*\))?/g);
  const tags = count(/[a-z][\w-]*/gi);
  return inside.reduce<Weight>((sum, add) => [sum[0] + add[0], sum[1] + add[1], sum[2] + add[2]], [own[0], classes, own[2] + tags]);
}

function rulesIn(file: string): Rule[] {
  const sheet = document.createElement("style");
  sheet.textContent = readFileSync(file, "utf8");
  document.head.appendChild(sheet);
  const rules = [...sheet.sheet!.cssRules].filter((rule): rule is CSSStyleRule => "selectorText" in rule);
  sheet.remove();
  return rules.flatMap((rule) => parts(rule.selectorText).map((selector) => ({ selector, weight: weigh(selector), style: rule.style })));
}
const overlaps = (a: string, b: string) => a === b || a.startsWith(`${b}-`) || b.startsWith(`${a}-`);
const target = (selector: string) => selector.replace(/::[\w-]+$/, "");
const pseudo = (selector: string) => /::[\w-]+$/.exec(selector)?.[0] ?? "";

function ties(page: HTMLElement, own: Rule[], shared: Rule[]) {
  const found = new Set<string>();
  for (const rule of own) for (const other of shared) {
    if (compare(rule.weight, other.weight) !== 0 || pseudo(rule.selector) !== pseudo(other.selector)) continue;
    const clash = [...rule.style].find((name) => [...other.style].some((against) => overlaps(name, against)
      && rule.style.getPropertyPriority(name) === other.style.getPropertyPriority(against)
      && rule.style.getPropertyValue(name) !== other.style.getPropertyValue(against)));
    if (clash && [...page.querySelectorAll(target(rule.selector))].some((element) => element.matches(target(other.selector)))) {
      found.add(`${rule.selector} ties with ${other.selector} on ${clash}`);
    }
  }
  return [...found];
}

afterEach(cleanup);

describe("stylesheet order", () => {
  it("weighs selectors the way browsers do", () => {
    expect([".pay-display :is(h2, h3)", ".pay .pay-display :is(h2, h3)", ".a:has(> :checked) + b::before", "#a :where(.b) [c=d]:hover"].map(weigh))
      .toEqual([[0, 1, 1], [0, 2, 1], [0, 2, 2], [1, 2, 0]]);
  });
  it.each([
    ["pay calculator", () => <PayCalculator />, [PAY]],
    ["sole trader tax calculator", () => <SoleTraderTaxCalculator />, [PAY, SOLE]],
  ])("doesn't leave the look of the %s to load order", (_name, page, files) => {
    const { container } = render(<div className="tools-shell">{page()}</div>);
    expect(ties(container, files.flatMap(rulesIn), SHARED.flatMap(rulesIn))).toEqual([]);
  });
});
