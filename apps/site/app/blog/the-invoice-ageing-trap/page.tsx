/* oxlint-disable next/no-html-link-for-pages -- Vinext renders these same-origin routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import { findBlogPost } from "../../../lib/blog/posts";
import StoryBody from "../../../content/blog/the-invoice-ageing-trap.mdx";

export const metadata: Metadata = pageMetadata({
  title: "Invoice Ageing by Due Date",
  description:
    "Use invoice due dates to separate upcoming and overdue amounts. See how the same Australian receivables ledger can produce different ageing reports.",
  alternates: { canonical: "/blog/the-invoice-ageing-trap" },
  type: "article",
});

export default function InvoiceAgeingArticle() {
  return <BlogArticle post={findBlogPost("the-invoice-ageing-trap")}>
    <StoryBody components={tammyMdxComponents} />
  </BlogArticle>;
}
