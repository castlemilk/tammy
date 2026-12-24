/* oxlint-disable next/no-html-link-for-pages -- Vinext handles these static same-origin routes. */
import type { ReactNode } from "react";
import { SITE_ORIGIN } from "../lib/site-config";
import {
  helpLinks,
  type NavLink,
  sectionLabel,
  type SiteSection,
  toolByPath,
  toolCategoryHref,
  toolCategoryLinks,
} from "../lib/site-nav";
import { toolCategories } from "../lib/tool-library";
import { ArtFooter } from "./art-footer";
import { SiteHeader } from "./site-header";

export const origin = SITE_ORIGIN;

type ShellSection = Exclude<SiteSection, "product">;

const BROWSER_NOTE =
  "Tools run locally in your browser. Nothing here files a BAS, issues an invoice in Tammy, or sends business records to a server.";

const FOOTER_NOTES: Record<ShellSection, string> = {
  tools: BROWSER_NOTE,
  guides: BROWSER_NOTE,
  journal: BROWSER_NOTE,
  help: "Tammy is development software.",
};

function sectionBar(section: ShellSection, path: string | undefined): {
  links?: readonly NavLink[];
  label?: string;
  current?: string;
} {
  // The hub's own filter already lists the categories, so the bar would say it twice.
  if (section === "tools" && path !== "/tools") {
    const tool = path ? toolByPath(path) : undefined;
    return {
      links: toolCategoryLinks(false),
      label: "Categories",
      current: tool ? toolCategoryHref(tool.category) : undefined,
    };
  }
  if (section === "help") return { links: helpLinks, label: "Help", current: path };
  return {};
}

/**
 * The shell for every page outside the landing story: free tools, guides, the
 * Journal and the help pages. One header, one breadcrumb shape, one footer.
 */
export function ToolsShell({ children, section = "tools", path }: {
  readonly children: ReactNode;
  readonly section?: ShellSection;
  /** This page's route, so the header and section bar can mark where you are. */
  readonly path?: string;
}) {
  const bar = sectionBar(section, path);
  return (
    <>
      <a href="#tools-main" className="skip-link">Skip to content</a>
      <SiteHeader
        section={section}
        path={path}
        sectionLinks={bar.links}
        sectionLabel={bar.label}
        currentSectionHref={bar.current}
      />
      <div className="tools-shell" data-section={section}>
        <main id="tools-main" tabIndex={-1}>{children}</main>
      </div>
      <ArtFooter tone="light" note={FOOTER_NOTES[section]} />
    </>
  );
}

/** Breadcrumbs share one shape everywhere: Home, the section, any group, then the page. */
export function SiteBreadcrumb({ trail = [], current }: { readonly trail?: readonly NavLink[]; readonly current: string }) {
  return (
    <nav aria-label="Breadcrumb" className="tools-breadcrumb site-breadcrumb">
      <a href="/">Home</a>
      {trail.map((link) => (
        <span key={link.href} className="site-breadcrumb-step">
          <span aria-hidden="true">/</span>
          <a href={link.href}>{link.label}</a>
        </span>
      ))}
      <span aria-hidden="true">/</span>
      <span aria-current="page">{current}</span>
    </nav>
  );
}

/** Home / Free tools / its category / the tool. */
export function ToolsBreadcrumb({ current, path }: { readonly current: string; readonly path?: string }) {
  const tool = path ? toolByPath(path) : undefined;
  const category = tool ? toolCategories.find((item) => item.id === tool.category) : undefined;
  const trail: NavLink[] = [{ href: "/tools", label: sectionLabel("tools") }];
  if (tool && category) trail.push({ href: toolCategoryHref(tool.category), label: category.label });
  return <SiteBreadcrumb trail={trail} current={current} />;
}

export function ToolStructuredData({ name, description, path }: { readonly name: string; readonly description: string; readonly path: string }) {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name, description, url: origin + path,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web browser",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: 0, priceCurrency: "AUD" },
    inLanguage: "en-AU",
    publisher: { "@type": "Organization", name: "Gamma Systems Pty Ltd" },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />;
}
