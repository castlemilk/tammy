"use client";
/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */

import { type ReactNode, useEffect, useRef, useState } from "react";
import { type NavLink, primarySections, type SiteSection } from "../lib/site-nav";
import { SiteBrand } from "./site-brand";

/**
 * The one header on every page. The top row names the site's five places and
 * never changes; the section bar under it holds the current place's own
 * chapters (landing anchors, tool categories, help pages).
 */
export function SiteHeader({
  section,
  path,
  sectionLinks,
  sectionLabel,
  currentSectionHref,
  onHome = false,
  className,
  extra,
}: {
  readonly section: SiteSection;
  /** The route this page is, so its own section link reads as the current page. */
  readonly path?: string;
  readonly sectionLinks?: readonly NavLink[];
  readonly sectionLabel?: string;
  readonly currentSectionHref?: string;
  readonly onHome?: boolean;
  readonly className?: string;
  /** Extra chrome beside the action, such as the landing page's room label. */
  readonly extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const menuRef = useRef<HTMLButtonElement>(null);
  const availability = onHome ? "#availability" : "/#availability";

  // While the menu is open: move focus into it, close on Escape (returning
  // focus to the button) and close on a press anywhere outside the header.
  useEffect(() => {
    if (!open) return;
    navRef.current?.querySelector<HTMLAnchorElement>("a")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      menuRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  return (
    <header
      ref={headerRef}
      className={["site-header", className].filter(Boolean).join(" ")}
      data-menu={open ? "open" : "closed"}
      data-section={section}
    >
      <div className="site-header-bar">
        <SiteBrand className="site-header-brand" />
        <nav ref={navRef} className="site-header-nav" id="site-primary-nav" aria-label="Primary navigation">
          {primarySections.map((item) => (
            <a
              key={item.id}
              href={item.href}
              aria-current={item.id === section ? (path === item.href ? "page" : "location") : undefined}
              onClick={() => setOpen(false)}
            >
              {item.label}
            </a>
          ))}
          {/* On phones the Availability button gives way to the menu, so the link lives here too. */}
          <a className="site-header-nav-narrow" href={availability} onClick={() => setOpen(false)}>
            Availability
          </a>
        </nav>
        <div className="site-header-actions">
          {extra}
          <a className="site-header-action" href={availability}>
            Availability
          </a>
          <button
            ref={menuRef}
            type="button"
            className="site-header-action site-header-menu"
            aria-expanded={open}
            aria-controls="site-primary-nav"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Close" : "Menu"}
          </button>
        </div>
      </div>
      {sectionLinks && sectionLinks.length > 0 && (
        <nav className="site-subnav" aria-label={sectionLabel ?? "Section navigation"}>
          <div className="site-subnav-inner">
            {sectionLabel && <span className="site-subnav-label" aria-hidden="true">{sectionLabel}</span>}
            {sectionLinks.map((link) => (
              <a
                key={link.href}
                href={link.href}
                aria-current={link.href === currentSectionHref ? (link.href.includes("#") ? "location" : "page") : undefined}
              >
                {link.label}
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}

