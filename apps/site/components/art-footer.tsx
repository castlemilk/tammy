/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
import { publicContent } from "../content/public-content.generated";
import { footerGroups } from "../lib/site-nav";
import type { FieldTone } from "../lib/wheat-field";
import { SiteBrand } from "./site-brand";
import { WheatField } from "./wheat-field";

const { identity } = publicContent;

// Plate 02: one orange key, the equals, standing in a wheat field.
const PLATES: Record<FieldTone, string> = {
  dark: "Plate 02 · Wheatbelt, blue hour",
  light: "Plate 02 · Wheatbelt, first light",
};

/**
 * The site footer: links and small print in the sky over a wheat field.
 * The scene is decorative; anyone who asks for reduced motion gets the still.
 */
export function ArtFooter({
  tone,
  note,
  onHome = false,
}: {
  readonly tone: FieldTone;
  readonly note: string;
  readonly onHome?: boolean;
}) {
  return (
    <footer className="tm-art-footer" data-tone={tone}>
      <WheatField tone={tone} />
      <div className="tm-art-footer-content">
        <div className="tm-art-footer-top">
          <div className="tm-art-footer-brand">
            <SiteBrand />
            <p>Private accounting for Australian businesses, kept on your Mac.</p>
          </div>
          <nav className="tm-art-footer-nav" aria-label="Footer navigation">
            {footerGroups(onHome).map((group) => (
              <div key={group.title}>
                <h2>{group.title}</h2>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.href}>
                      <a href={link.href}>{link.label}</a>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="tm-art-footer-legal">
          <span>{identity.copyright}</span>
          <span className="tm-art-footer-note">{note}</span>
          <span className="tm-art-footer-plate">{PLATES[tone]}</span>
        </p>
        <p className="tm-art-footer-statement">Every figure stays on your Mac.</p>
      </div>
    </footer>
  );
}
