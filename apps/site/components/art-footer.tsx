/* oxlint-disable next/no-html-link-for-pages -- Vinext serves static same-origin routes. */
/* oxlint-disable next/no-img-element -- The reduced-motion still is a committed local WebP; Vinext needs no image loader. */
import { publicContent } from "../content/public-content.generated";
import { SiteBrand } from "./site-brand";

const { identity } = publicContent;

type Tone = "dark" | "light";

// Plate 01: a desk calculator resting on a salt lake. The loop is six
// seconds of ripples from its orange key; the still is its first frame.
const PLATES: Record<Tone, { readonly name: string; readonly media: string }> = {
  dark: { name: "Plate 01 · Salt lake, blue hour", media: "/assets/footer-art-dark" },
  light: { name: "Plate 01 · Salt lake, first light", media: "/assets/footer-art-light" },
};

function groups(home: string) {
  return [
    {
      title: "Tammy for Mac",
      links: [
        { href: `${home}#workflow`, label: "How it works" },
        { href: `${home}#features`, label: "Features" },
        { href: `${home}#privacy-first`, label: "Privacy and encryption" },
        { href: `${home}#questions`, label: "Questions" },
      ],
    },
    {
      title: "Free to use",
      links: [
        { href: "/tools", label: "All free tools" },
        { href: "/guides", label: "Guides" },
        { href: "/blog", label: "Journal" },
        { href: "/rss.xml", label: "Journal RSS" },
      ],
    },
    {
      title: "The small print",
      links: [
        { href: "/privacy", label: "Privacy policy" },
        { href: "/support", label: "Support" },
        { href: `${home}#availability`, label: "Release status" },
      ],
    },
  ] as const;
}

/**
 * The site footer: links and small print set over a looping salt lake scene.
 * The scene is decorative; anyone who asks for reduced motion gets the still.
 */
export function ArtFooter({
  tone,
  note,
  onHome = false,
}: {
  readonly tone: Tone;
  readonly note: string;
  readonly onHome?: boolean;
}) {
  const plate = PLATES[tone];
  return (
    <footer className="tm-art-footer" data-tone={tone}>
      <div className="tm-art-footer-scene" aria-hidden="true">
        <video
          className="tm-art-footer-motion"
          autoPlay
          muted
          loop
          playsInline
          preload="metadata"
          poster={`${plate.media}-still.webp`}
          width={1440}
          height={938}
          tabIndex={-1}
        >
          <source src={`${plate.media}.webm`} type="video/webm" />
          <source src={`${plate.media}.mp4`} type="video/mp4" />
        </video>
        <img
          className="tm-art-footer-still"
          src={`${plate.media}-still.webp`}
          alt=""
          width={1440}
          height={938}
          loading="lazy"
          decoding="async"
        />
      </div>
      <div className="tm-art-footer-content">
        <div className="tm-art-footer-top">
          <div className="tm-art-footer-brand">
            <SiteBrand />
            <p>Private accounting for Australian businesses, kept on your Mac.</p>
          </div>
          <nav className="tm-art-footer-nav" aria-label="Footer navigation">
            {groups(onHome ? "" : "/").map((group) => (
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
          <span className="tm-art-footer-plate">{plate.name}</span>
        </p>
        <p className="tm-art-footer-statement">Every figure stays on your Mac.</p>
      </div>
    </footer>
  );
}
