/* oxlint-disable next/no-html-link-for-pages -- Vinext serves same-origin static routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { findBlogPost } from "../../../lib/blog/posts";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import MdxBody from "../../../content/blog/lodge-sole-trader-tax-return-mytax.mdx";
export const metadata: Metadata = pageMetadata({
  title: "How to Lodge a Sole Trader Tax Return",
  description:
    "See where Australian sole traders report business income and expenses in myTax, and what records to gather before lodging an individual return.",
  alternates: { canonical: "/blog/lodge-sole-trader-tax-return-mytax" },
  type: "article",
});
export default function MyTaxSoleTraderArticle() {
  return <BlogArticle post={findBlogPost("lodge-sole-trader-tax-return-mytax")}>
    <MdxBody components={tammyMdxComponents} />
  </BlogArticle>;
}
