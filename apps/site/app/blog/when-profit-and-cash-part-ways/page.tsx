/* oxlint-disable next/no-html-link-for-pages -- Vinext renders these same-origin routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import { findBlogPost } from "../../../lib/blog/posts";
import StoryBody from "../../../content/blog/when-profit-and-cash-part-ways.mdx";

export const metadata: Metadata = pageMetadata({
  title: "Why Profit and Cash Flow Differ",
  description: "See why $8,000 operating profit and $5,000 net cash movement can both be correct. A clear bridge between receivables, payables, expenses and the bank.",
  alternates: { canonical: "/blog/when-profit-and-cash-part-ways" },
  type: "article",
});

export default function ProfitCashArticle() {
  return <BlogArticle post={findBlogPost("when-profit-and-cash-part-ways")}>
    <StoryBody components={tammyMdxComponents} />
  </BlogArticle>;
}
