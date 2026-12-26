/*
 * The shared landing vocabulary as server-safe React pieces. Styles are in
 * app/landing.css. Nothing here is a client component, so these can be used
 * inside server sections and inside client islands alike.
 */
import type { ReactNode } from "react";
import { aud } from "../../lib/tools/calculations";

/** Joins class names. Landing classes are never Tailwind utilities, so nothing needs merging. */
export function cx(...parts: (string | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}

/** Diagonal arrow for primary actions. Decorative: the link owns its name. */
export function Arrow({ className }: { className?: string }) {
  return (
    <svg className={cx("lp-arrow", className)} viewBox="0 0 20 20" fill="none" aria-hidden="true" focusable="false">
      <path d="M5 15 15 5M6.5 5H15v8.5" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The check a person leaves. Give it data-enter="draw" inside a scene to draw it. */
export function Tick({ className, label, ...rest }: { className?: string; label?: string } & Record<`data-${string}`, string | undefined>) {
  return (
    <svg
      className={cx("lp-tick", className)}
      viewBox="0 0 24 24"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      {...rest}
    >
      <path d="M4.2 13.4c2.1 1.5 3.5 3.1 4.9 5.2 2.6-5.4 5.9-9.6 10.9-13.4" pathLength={1} />
    </svg>
  );
}

export type PillTone = "plain" | "ok" | "warn" | "deep";

/** Record state label. tone: ok = sage/forest, warn = amber, plain = paper. */
export function Pill({
  tone = "plain",
  dot = false,
  tick = false,
  className,
  children,
  ...rest
}: {
  tone?: PillTone;
  dot?: boolean;
  tick?: boolean;
  className?: string;
  children: ReactNode;
} & Record<`data-${string}`, string | undefined>) {
  return (
    <span className={cx("lp-pill", className)} data-tone={tone} {...rest}>
      {dot ? <i className="lp-pill-dot" aria-hidden="true" /> : null}
      {tick ? <Tick /> : null}
      {children}
    </span>
  );
}

/** Whole-cent AUD amount in tabular figures. It arrives whole: never tween it. */
export function Money({ cents, className }: { cents: number; className?: string }) {
  return <span className={cx("lp-num", className)}>{aud(cents)}</span>;
}

/** Marginalia: a limit printed once, beside the claim it qualifies. */
export function Note({ children, className }: { children: ReactNode; className?: string }) {
  return <p className={cx("lp-note", className)}>{children}</p>;
}

/**
 * The illustrative application window, drawn in the desktop app's own style:
 * a paper bar with the breadcrumb and the "Local data" lock. It carries its
 * own label, so a scene needs no further "not a screenshot" disclaimer. No
 * macOS traffic lights: this must never pass for a capture.
 */
export function AppWindow({
  title,
  className,
  children,
  label = "Illustrative workspace · synthetic figures",
  local = "Local data",
  bar,
}: {
  title: ReactNode;
  className?: string;
  children: ReactNode;
  label?: string | null;
  local?: string | null;
  /** Extra controls for the right of the bar, such as a lock toggle. */
  bar?: ReactNode;
}) {
  return (
    <div className={cx("lp-window", className)}>
      <div className="lp-window-bar">
        <span className="lp-window-title">{title}</span>
        {label ? <span className="lp-window-label">{label}</span> : null}
        {local ? (
          <span className="lp-window-local">
            <Icon name="lock" />
            {local}
          </span>
        ) : null}
        {bar}
      </div>
      {children}
    </div>
  );
}

/** The standing caption for illustrative scenes. */
export function FigNote({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <figcaption className={cx("lp-fig-note", className)}>
      {children ?? "Illustrative interface. Synthetic examples, not a live account or actual application capture."}
    </figcaption>
  );
}

const iconPaths = {
  lock: "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  check: "M5 12.5l4.5 4.5L19 7.5",
  overview: "M4 4h7v7H4z M13 4h7v7h-7z M4 13h7v7H4z M13 13h7v7h-7z",
  document: "M3 6h6l2 2h10v12H3z M3 11h18",
  invoice: "M6 3h9l3 3v15H6z M15 3v3h3 M9 10h6 M9 13h6 M9 16h3",
  bank: "M3 9l9-5 9 5 M5 9v9 M9.5 9v9 M14.5 9v9 M19 9v9 M3 20h18",
  chart: "M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4z M5 17a3 3 0 0 1 3-3h11 M9 8h6",
  journal: "M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h4",
  balance: "M12 4v16 M7 20h10 M5 7h14 M5 7l-3 6a3 3 0 0 0 6 0z M19 7l-3 6a3 3 0 0 0 6 0z",
  gst: "M5 3h14v18H5z M7.5 6.5h3v3h-3z M13 8h3 M7.5 11.5h3v3h-3z M13 13h3 M8 18h8",
  audit: "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  upload: "M12 16V5 M7 10l5-5 5 5 M5 20h14",
  download: "M12 4v11 M7 10l5 5 5-5 M5 20h14",
  plus: "M12 5v14 M5 12h14",
  replay: "M4 12a8 8 0 0 1 14-5.3 M18 3v4h-4 M20 12a8 8 0 0 1-14 5.3 M6 21v-4h4",
  mac: "M4 5h16v11H4zM9 20h6M12 16v4",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v5 M16 3v5",
} as const;

/** Where each section icon carries its orange nav accent (shown on the current item). */
const iconAccents: Partial<Record<keyof typeof iconPaths, readonly [number, number]>> = {
  overview: [14.75, 5.75],
  document: [15.25, 13.75],
  invoice: [13.25, 14.25],
  bank: [10.25, 4.75],
  chart: [13.25, 9.25],
  journal: [14.25, 13.25],
  balance: [10.25, 2.25],
  gst: [7.25, 6.25],
  audit: [10.25, 13.75],
  calendar: [13.75, 13.25],
};

export type IconName = keyof typeof iconPaths;

/** Instrument line icons: 24px grid, 1.5px stroke, square ends. Decorative by default. */
export function Icon({ name, className, label }: { name: IconName; className?: string; label?: string }) {
  const accent = iconAccents[name];
  return (
    <svg
      className={cx("lp-icon tm-icon", className)}
      viewBox="0 0 24 24"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d={iconPaths[name]} />
      {accent ? (
        <rect className="tm-nav-accent" x={accent[0]} y={accent[1]} width="3.5" height="3.5" />
      ) : null}
    </svg>
  );
}
