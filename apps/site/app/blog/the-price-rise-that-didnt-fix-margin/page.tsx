/* oxlint-disable next/no-html-link-for-pages -- Vinext renders these same-origin routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import { findBlogPost } from "../../../lib/blog/posts";
import StoryBody from "../../../content/blog/the-price-rise-that-didnt-fix-margin.mdx";

export const metadata: Metadata = pageMetadata({
  title: "How a Price Change Affects Break-Even",
  description: "A real calculation behind cost-plus pricing. See why $10 more variable cost moves break-even from 75 to 100 sales, and when a price increase helps.",
  alternates: { canonical: "/blog/the-price-rise-that-didnt-fix-margin" },
  type: "article",
});

export default function PriceSensitivityArticle() {
  return <BlogArticle post={findBlogPost("the-price-rise-that-didnt-fix-margin")}>
    <StoryBody components={tammyMdxComponents} />
  </BlogArticle>;
}
