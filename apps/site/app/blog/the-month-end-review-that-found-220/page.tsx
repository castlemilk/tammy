/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import { findBlogPost } from "../../../lib/blog/posts";
import MdxBody from "../../../content/blog/the-month-end-review-that-found-220.mdx";

export const metadata: Metadata = pageMetadata({
  title: "A Worked Month-End Bank Reconciliation",
  description: "A practical month-end review: statement $15,000, ledger $14,780, a duplicated supplier payment and an interactive bookkeeping checklist.",
  alternates: { canonical: "/blog/the-month-end-review-that-found-220" },
  type: "article",
});

export default function MonthEndArticle() {
  return <BlogArticle post={findBlogPost("the-month-end-review-that-found-220")}>
    <MdxBody components={tammyMdxComponents} />
  </BlogArticle>;
}
