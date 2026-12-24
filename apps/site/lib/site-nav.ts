/**
 * The site map in one place. Every header, section bar, breadcrumb and footer
 * reads from here, so the landing page, the tools, the reading pages and the
 * small print always describe the same structure.
 *
 *   Tammy for Mac  /          the product story (in-page sections below)
 *   Free tools     /tools     hub grouped by category, then /tools/<tool>
 *   Guides         /guides    reference explainers
 *   Journal        /blog      worked examples (URL kept for existing links)
 *   Support        /support   help, with /privacy beside it
 */
import { publicTools, toolCategories, type PublicTool, type ToolCategory } from "./tool-library";

export type SiteSection = "product" | "tools" | "guides" | "journal" | "help";

export interface NavLink {
  readonly href: string;
  readonly label: string;
}

export const primarySections: ReadonlyArray<NavLink & { readonly id: SiteSection }> = [
  { id: "product", href: "/", label: "Tammy for Mac" },
  { id: "tools", href: "/tools", label: "Free tools" },
  { id: "guides", href: "/guides", label: "Guides" },
  { id: "journal", href: "/blog", label: "Journal" },
  { id: "help", href: "/support", label: "Support" },
];

export function sectionLabel(section: SiteSection): string {
  return primarySections.find((item) => item.id === section)?.label ?? "";
}

/** The product story's own chapters, as anchors on the landing page. */
export const productChapters: readonly NavLink[] = [
  { href: "#workflow", label: "How it works" },
  { href: "#features", label: "Features" },
  { href: "#privacy-first", label: "Privacy" },
  { href: "#questions", label: "Questions" },
  { href: "#availability", label: "Availability" },
];

/** Where a tool category lives on the hub. */
export function toolCategoryHref(category: ToolCategory, onHub = false): string {
  return (onHub ? "" : "/tools") + "#" + category;
}

export const toolCategoryLinks = (onHub = false): readonly NavLink[] =>
  toolCategories
    .filter((item): item is { id: ToolCategory; label: string; description: string } => item.id !== "all")
    .map((item) => ({ href: toolCategoryHref(item.id, onHub), label: item.label }));

export const helpLinks: readonly NavLink[] = [
  { href: "/support", label: "Support" },
  { href: "/privacy", label: "Privacy policy" },
];

export function toolByPath(path: string): PublicTool | undefined {
  return publicTools.find((tool) => tool.href === path);
}

export function toolByName(name: string): PublicTool | undefined {
  return publicTools.find((tool) => tool.name.toLocaleLowerCase("en-AU") === name.toLocaleLowerCase("en-AU"));
}

export function footerGroups(onHome: boolean): ReadonlyArray<{ readonly title: string; readonly links: readonly NavLink[] }> {
  const home = onHome ? "" : "/";
  return [
    {
      title: "Tammy for Mac",
      links: [
        { href: `${home}#workflow`, label: "How it works" },
        { href: `${home}#features`, label: "Features" },
        { href: `${home}#privacy-first`, label: "Privacy and encryption" },
        { href: `${home}#availability`, label: "Release status" },
      ],
    },
    {
      title: "Free tools",
      links: [
        { href: "/tools", label: "All free tools" },
        { href: toolCategoryHref("invoicing"), label: "Invoicing" },
        { href: toolCategoryHref("gst"), label: "GST & BAS" },
        { href: toolCategoryHref("cashflow"), label: "Cash flow" },
      ],
    },
    {
      title: "Learn",
      links: [
        { href: "/guides", label: "Guides" },
        { href: "/blog", label: "Journal" },
        { href: "/rss.xml", label: "Journal RSS" },
      ],
    },
    {
      title: "Help",
      links: [
        ...helpLinks,
        { href: `${home}#questions`, label: "Questions" },
      ],
    },
  ];
}
