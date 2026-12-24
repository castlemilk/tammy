/* oxlint-disable next/no-html-link-for-pages -- Vinext serves same-origin static routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { findBlogPost } from "../../../lib/blog/posts";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import MdxBody from "../../../content/blog/quarterly-bas-due-dates-australia.mdx";
export const metadata: Metadata = pageMetadata({
  title: "Quarterly BAS Due Dates in Australia",
  description:
    "Check standard Australian quarterly BAS due dates, see which months each quarter covers and confirm your deadline on the actual statement.",
  alternates: { canonical: "/blog/quarterly-bas-due-dates-australia" },
  type: "article",
});
export default function QuarterBasDatesArticle() {
  return <BlogArticle post={findBlogPost("quarterly-bas-due-dates-australia")}>
    <MdxBody components={tammyMdxComponents} />
  </BlogArticle>;
}
