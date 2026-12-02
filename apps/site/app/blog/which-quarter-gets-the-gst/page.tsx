/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import { findBlogPost } from "../../../lib/blog/posts";
import MdxBody from "../../../content/blog/which-quarter-gets-the-gst.mdx";

export const metadata: Metadata = pageMetadata({
  title: "Cash vs Non-Cash GST: Which BAS Quarter?",
  description:
    "Compare cash and non-cash GST accounting across two BAS quarters using the same invoice, payment and supplier purchase.",
  alternates: { canonical: "/blog/which-quarter-gets-the-gst" },
  type: "article",
});

export default function GstTimingArticle() {
  return <BlogArticle post={findBlogPost("which-quarter-gets-the-gst")}>
    <MdxBody components={tammyMdxComponents} />
  </BlogArticle>;
}
