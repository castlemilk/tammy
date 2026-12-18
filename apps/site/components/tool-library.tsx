"use client";
/* oxlint-disable next/no-html-link-for-pages -- Vinext serves these same-origin routes. */
/* oxlint-disable next/no-img-element -- Local vector category icons have no raster payload. */
import { useEffect, useRef, useState } from "react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { GammaEmptyState } from "./gamma/empty-state";
import { matchTools, publicTools, toolCategories, toolGroups, type PublicTool, type ToolCategory } from "../lib/tool-library";

function ToolCard({ tool, headingLevel }: { tool: PublicTool; headingLevel: "h3" | "h4" }) {
  const Heading = headingLevel;
  return <a className="tools-card tools-library-item" href={tool.href} aria-label={tool.name}>
    <div className="tools-library-top">
      <span className="tools-library-icon" aria-hidden="true">
        <img src={"/assets/" + tool.icon + ".svg"} alt="" width="34" height="34" loading="lazy"/>
      </span>
    </div>
    <div className="tools-library-copy">
      <Heading>{tool.name}</Heading>
      <p>{tool.summary}</p>
    </div>
    <span className="tools-card-foot">
      <span>{tool.note}</span>
      <span className="tools-library-direction" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none">
          <path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      </span>
    </span>
  </a>;
}

export function ToolLibrary() {
  const [category, setCategory] = useState<ToolCategory | "all">("all");
  const [query, setQuery] = useState("");
  const searchInput = useRef<HTMLInputElement>(null);
  const results = matchTools(query, category);
  const grouped = category === "all" && !query.trim();

  // The category links in the section bar point at #<category> on this page.
  // Show the grouped view again so the linked heading exists to scroll to.
  useEffect(() => {
    function showGroupFromHash() {
      const id = window.location.hash.slice(1);
      if (!toolCategories.some((item) => item.id === id && id !== "all")) return;
      setCategory("all");
      setQuery("");
      requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView());
    }
    window.addEventListener("hashchange", showGroupFromHash);
    return () => window.removeEventListener("hashchange", showGroupFromHash);
  }, []);

  function reset() {
    setQuery("");
    setCategory("all");
    searchInput.current?.focus();
  }

  return <>
    <div className="tools-library-controls">
      <div className="tools-library-search">
        <label htmlFor="tammy-tool-search">Find a tool</label>
        <span className="tools-library-search-input">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" width="19" height="19">
            <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="1.7"/>
            <path d="m15.3 15.3 4.4 4.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"/>
          </svg>
          <Input ref={searchInput} id="tammy-tool-search" type="search" name="tool-search" value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="GST, pricing, invoices..." autoComplete="off" />
          {query && <Button type="button" variant="ghost" className="tools-library-clear" aria-label="Clear search"
            onClick={() => { setQuery(""); searchInput.current?.focus(); }}>Clear</Button>}
        </span>
      </div>
      <fieldset className="tools-library-filter-group"><legend>Filter by business task</legend>
        <div className="tools-library-filters">
        {toolCategories.map((item) => {
          const count = item.id === "all"
            ? publicTools.length
            : publicTools.filter((tool) => tool.category === item.id).length;
          return <Button key={item.id} type="button" variant="ghost" className="tools-library-filter"
            aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>
            {item.label}<span className="tools-library-filter-count">{count}</span>
          </Button>;
        })}
      </div>
      </fieldset>
    </div>

    <output className="tools-library-count" aria-live="polite">
      {results.length === 1 ? "1 tool" : results.length + " tools"} available
      {category !== "all" || query.trim() ? " for this selection" : ""}
    </output>
    {results.length === 0 ? null : grouped ? <div className="tools-library-groups" id="tool-results">
      {toolGroups().map((group) => <section key={group.id} id={group.id} className="tools-library-group"
          aria-labelledby={group.id + "-heading"}>
        <header className="tools-library-group-head">
          <h3 id={group.id + "-heading"}>{group.label}</h3>
          <p>{group.description}</p>
        </header>
        <div className="tools-card-grid tools-library-grid">
          {group.tools.map((tool) => <ToolCard key={tool.href} tool={tool} headingLevel="h4" />)}
        </div>
      </section>)}
    </div> : <div className="tools-card-grid tools-library-grid" id="tool-results">
      {results.map((tool) => <ToolCard key={tool.href} tool={tool} headingLevel="h3" />)}
    </div>}
    {results.length === 0 && <GammaEmptyState className="tools-library-empty" title="No matching tools."
      description="Try a different search, or reset the filters to see all twelve tools.">
      <Button type="button" onClick={reset}>Show all tools</Button>
    </GammaEmptyState>}
  </>;
}
