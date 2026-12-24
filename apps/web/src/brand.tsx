// Tammy Instrument brand: the four-key mark and the tammy wordmark.
// Keys follow currentColor; the top-right key is always the orange signal.
import type { SVGProps } from "react";

const KEYS = [
  [4, 4, false],
  [26, 4, true],
  [4, 26, false],
  [26, 26, false],
] as const;

export function TammyMark({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg
      aria-hidden="true"
      className={["tm-mark", className].filter(Boolean).join(" ")}
      focusable="false"
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      {KEYS.map(([x, y, signal]) => (
        <rect
          className={signal ? "tm-mark-signal" : "tm-mark-key"}
          fill={signal ? "var(--signal, #FF5A1F)" : "currentColor"}
          height="18"
          key={`${x}-${y}`}
          rx="3"
          width="18"
          x={x}
          y={y}
        />
      ))}
    </svg>
  );
}

const WORDMARK_GLYPHS =
  "M16.15 0Q11.48 0 9.3 -2.17Q7.11 -4.33 7.11 -9.03V-37.06H15.51V-10.01Q15.51 -7.86 16.42 -7.06Q17.34 -6.26 19.22 -6.26H23.41V0ZM2.27 -23.76V-30.02H23.41V-23.76Z M35.86 0.67Q31.17 0.67 28.24 -1.49Q25.3 -3.65 25.3 -7.53Q25.3 -11.47 27.79 -13.64Q30.28 -15.8 35.19 -16.8L44.84 -18.73Q44.84 -21.64 43.53 -23.12Q42.22 -24.6 39.74 -24.6Q37.36 -24.6 36.02 -23.49Q34.69 -22.39 34.25 -20.28L25.8 -20.64Q26.68 -25.61 30.28 -28.15Q33.89 -30.69 39.74 -30.69Q46.46 -30.69 49.85 -27.48Q53.24 -24.28 53.24 -18.12V-7.91Q53.24 -6.63 53.68 -6.19Q54.11 -5.76 54.95 -5.76H55.79V0Q55.4 0.12 54.52 0.22Q53.65 0.31 52.79 0.31Q51 0.31 49.46 -0.28Q47.91 -0.87 46.98 -2.38Q46.05 -3.89 46.05 -6.63L46.75 -6.05Q46.22 -4.04 44.78 -2.52Q43.33 -1 41.08 -0.16Q38.82 0.67 35.86 0.67ZM37.86 -5.08Q39.95 -5.08 41.51 -5.91Q43.08 -6.74 43.96 -8.29Q44.84 -9.84 44.84 -12.01V-13.46L38.04 -12.01Q35.99 -11.58 34.97 -10.67Q33.96 -9.76 33.96 -8.31Q33.96 -6.78 34.96 -5.93Q35.95 -5.08 37.86 -5.08Z M58.5 0V-30.02H66.07L66.34 -22.78L65.6 -23.14Q66.17 -25.54 67.43 -27.22Q68.69 -28.9 70.49 -29.79Q72.28 -30.69 74.42 -30.69Q78.19 -30.69 80.51 -28.51Q82.82 -26.33 83.47 -22.62L82.44 -22.58Q82.96 -25.22 84.21 -27.02Q85.47 -28.82 87.32 -29.75Q89.17 -30.69 91.47 -30.69Q94.56 -30.69 96.81 -29.39Q99.06 -28.09 100.3 -25.55Q101.54 -23.02 101.54 -19.3V0H93.14V-16.98Q93.14 -20.51 92.06 -22.27Q90.98 -24.02 88.6 -24.02Q87.07 -24.02 86 -23.18Q84.93 -22.34 84.36 -20.74Q83.79 -19.13 83.79 -16.84V0H76.19V-16.84Q76.19 -20.35 75.2 -22.19Q74.2 -24.02 71.74 -24.02Q70.2 -24.02 69.13 -23.18Q68.06 -22.34 67.48 -20.73Q66.9 -19.11 66.9 -16.84V0Z M107.22 0V-30.02H114.79L115.06 -22.78L114.32 -23.14Q114.89 -25.54 116.15 -27.22Q117.41 -28.9 119.21 -29.79Q121 -30.69 123.14 -30.69Q126.91 -30.69 129.23 -28.51Q131.54 -26.33 132.19 -22.62L131.16 -22.58Q131.68 -25.22 132.93 -27.02Q134.19 -28.82 136.04 -29.75Q137.89 -30.69 140.19 -30.69Q143.28 -30.69 145.53 -29.39Q147.78 -28.09 149.02 -25.55Q150.26 -23.02 150.26 -19.3V0H141.86V-16.98Q141.86 -20.51 140.78 -22.27Q139.7 -24.02 137.32 -24.02Q135.79 -24.02 134.72 -23.18Q133.65 -22.34 133.08 -20.74Q132.51 -19.13 132.51 -16.84V0H124.91V-16.84Q124.91 -20.35 123.92 -22.19Q122.92 -24.02 120.46 -24.02Q118.92 -24.02 117.85 -23.18Q116.78 -22.34 116.2 -20.73Q115.62 -19.11 115.62 -16.84V0Z M158.44 8.4V2.14H162.42Q163.86 2.14 164.54 1.71Q165.23 1.29 165.63 0.22L166.29 -1.5H163.99L153.43 -30.02H162.01L168.87 -9.36L175.35 -30.02H183.93L172.39 2.84Q171.35 5.82 169.45 7.11Q167.55 8.4 164.15 8.4Z";

/** The tammy wordmark. The visible name stays in the accessibility tree as text. */
export function TammyWordmark({
  className,
  label = "tammy",
  ...props
}: SVGProps<SVGSVGElement> & { readonly label?: string }) {
  return (
    <span className={["tm-wordmark-lockup", className].filter(Boolean).join(" ")}>
      <svg
        aria-hidden="true"
        className="tm-mark tm-wordmark"
        focusable="false"
        viewBox="-2 -41.76 239.41 52.16"
        xmlns="http://www.w3.org/2000/svg"
        {...props}
      >
        <g transform="translate(-3.976 -43.736) scale(0.994)">
          {KEYS.map(([x, y, signal]) => (
            <rect
              className={signal ? "tm-mark-signal" : "tm-mark-key"}
              fill={signal ? "var(--signal, #FF5A1F)" : "currentColor"}
              height="18"
              key={`${x}-${y}`}
              rx="3"
              width="18"
              x={x}
              y={y}
            />
          ))}
        </g>
        <path
          className="tm-mark-key"
          d={WORDMARK_GLYPHS}
          fill="currentColor"
          transform="translate(51.49 0)"
        />
      </svg>
      <span className="tm-sr-only">{label}</span>
    </span>
  );
}
