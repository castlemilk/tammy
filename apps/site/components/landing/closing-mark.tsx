"use client";

/*
 * The brand mark, drawn large on graphite: four keys, the top-right one orange,
 * the same geometry as components/site-brand.tsx.
 *
 * The flourish: when the mark starts below the fold, the orange key goes down
 * and comes back up once as the band comes into view, like the key that ends a
 * sum. The server, reduced motion, jsdom and a mark already on screen at load
 * all get the resting mark. The island only reports the phase; the
 * choreography is CSS in closing.css.
 */
import { useScenePhase } from "./motion";

export function ClosingMark() {
  const [ref, phase] = useScenePhase<HTMLSpanElement>("0px 0px -32% 0px");

  return (
    <span ref={ref} className="lp-closing-mark" data-phase={phase} aria-hidden="true">
      <span className="lp-closing-key" />
      <span className="lp-closing-key" data-signal="" />
      <span className="lp-closing-key" />
      <span className="lp-closing-key" />
    </span>
  );
}
