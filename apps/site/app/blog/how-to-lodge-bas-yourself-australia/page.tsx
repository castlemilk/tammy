/* oxlint-disable next/no-html-link-for-pages -- Vinext serves same-origin static routes. */
import type { Metadata } from "next";
import { pageMetadata } from "../../../lib/site-metadata";
import { BlogArticle } from "../../../components/blog-article";
import { findBlogPost } from "../../../lib/blog/posts";
import { tammyMdxComponents } from "../../../components/mdx/tammy-components";
import MdxBody from "../../../content/blog/how-to-lodge-bas-yourself-australia.mdx";
export const metadata: Metadata = pageMetadata({
  title: "How to Lodge Your Own BAS in Australia",
  description: "Step-by-step self-lodgement BAS preparation: find your ATO activity statement, review G1, 1A and 1B, lodge online and retain the acknowledgement.",
  alternates: { canonical: "/blog/how-to-lodge-bas-yourself-australia" },
  type: "article",
});
export default function SelfLodgeBasArticle() {
  return <BlogArticle post={findBlogPost("how-to-lodge-bas-yourself-australia")}>
    <MdxBody components={tammyMdxComponents} />
  </BlogArticle>;
}
