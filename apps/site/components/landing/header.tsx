"use client";

import { productChapters } from "../../lib/site-nav";
import { SiteHeader } from "../site-header";

/**
 * The landing page wears the same header as every other page. Its section bar
 * lists the product story's own chapters, and the room chip (set by
 * motion.tsx through .lp-header[data-room]) names where the software on
 * screen runs.
 */
export function LandingHeader() {
  return (
    <SiteHeader
      section="product"
      path="/"
      onHome
      className="lp-header"
      sectionLinks={productChapters}
      sectionLabel="On this page"
      extra={
        <span className="lp-header-room" aria-hidden="true">
          <span data-room-label="mac">On your Mac</span>
          <span data-room-label="browser">In your browser</span>
          <span data-room-label="reading">Reading</span>
        </span>
      }
    />
  );
}
