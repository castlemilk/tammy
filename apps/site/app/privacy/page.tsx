/* oxlint-disable next/no-html-link-for-pages -- Vinext serves these static same-origin routes without a Next runtime. */
import type { Metadata } from "next";
import { pageMetadata } from "../../lib/site-metadata";
import { PolicyDocument, policySectionId } from "../../components/policy-document";
import { publicContent } from "../../content/public-content.generated";
import { SiteBreadcrumb, ToolsShell } from "../../components/tools-shell";

const { identity, policy } = publicContent;

export const metadata: Metadata = pageMetadata({
  title: "Privacy policy",
  description: `${identity.appStoreName}'s privacy policy for the macOS app and public website.`,
  alternates: { canonical: "/privacy" },
});

export default function PrivacyPage() {
  return (
    <ToolsShell section="help" path="/privacy">
      <SiteBreadcrumb current="Privacy policy" />
      <div className="document-page">
        <header className="document-heading">
          <h1>Privacy policy</h1>
          <p>
            Effective {policy.effectiveDate}. Last updated {policy.effectiveDate}.
          </p>
        </header>
        <nav aria-label="Privacy policy contents" className="policy-contents">
          <h2>Contents</h2>
          <ol>
            {policy.sections.map((section) => (
              <li key={section.heading}>
                <a href={`#${policySectionId(section.heading)}`}>{section.heading}</a>
              </li>
            ))}
          </ol>
        </nav>
        <PolicyDocument sections={policy.sections} />
        <p className="document-contact">
          Questions about this policy? Visit <a href="/support">Support</a>.
        </p>
      </div>
    </ToolsShell>
  );
}
