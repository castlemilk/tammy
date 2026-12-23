"use client";

/* oxlint-disable next/no-img-element -- The still is a committed local WebP; Vinext needs no image loader. */
import { useEffect, useRef, useState } from "react";
import { createWheatField, type FieldTone, type WheatField as Field } from "../lib/wheat-field";

// The still was taken three seconds in, so the moving field starts there.
const FIRST_MOMENT = 3;
const FRAME = 1000 / 30;

const picture = async (src: string) => {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
};

/**
 * Plate 02: a wheat field with one orange key standing in it. The page always
 * has the still. When motion is welcome and the browser can draw it, the same
 * field is drawn over the still with wind moving through it.
 */
export function WheatField({ tone }: { readonly tone: FieldTone }) {
  const scene = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const paused = useRef(false);
  const wake = useRef<() => void>(() => {});
  const [live, setLive] = useState(false);
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const box = scene.current;
    const sheet = canvas.current;
    const footer = box?.parentElement;
    if (!box || !sheet || !footer) return;
    if (typeof IntersectionObserver === "undefined" || typeof matchMedia === "undefined") return;

    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let field: Field | null = null;
    let asked = false;
    let gone = false;
    let near = false;
    let frame = 0;
    let drawnAt = 0;
    let clock = FIRST_MOMENT;

    const running = () => field !== null && near && !paused.current && !calm.matches && !document.hidden;

    const tick = (now: number) => {
      frame = 0;
      if (!running()) return;
      frame = requestAnimationFrame(tick);
      const passed = drawnAt ? now - drawnAt : FRAME;
      if (passed < FRAME - 2) return;
      // A long gap means the page was away. The wind picks up where it was.
      clock += Math.min(passed, 100) / 1000;
      drawnAt = now;
      field?.draw(clock);
    };

    const start = () => {
      if (frame || !running()) return;
      drawnAt = 0;
      frame = requestAnimationFrame(tick);
    };

    const fit = () => {
      if (!field) return;
      const { width, height } = box.getBoundingClientRect();
      field.resize(width, height, Math.min(devicePixelRatio || 1, width < 700 ? 2 : 1.5));
      field.draw(clock);
    };

    const open = async () => {
      if (asked || calm.matches) return;
      asked = true;
      const gl = sheet.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
      if (!gl) return;
      try {
        const [plate, keycap] = await Promise.all([
          picture(`/assets/footer-field-${tone}.webp`),
          picture(`/assets/footer-key-${tone}.webp`),
        ]);
        if (gone) return;
        field = createWheatField(gl, tone, { plate, keycap });
      } catch {
        return; // The still stays.
      }
      if (!field) return;
      fit();
      setLive(true);
      start();
    };

    const watch = new IntersectionObserver(
      ([entry]) => {
        near = entry?.isIntersecting ?? false;
        if (near) void open();
        start();
      },
      { rootMargin: "240px 0px" },
    );
    watch.observe(box);
    const size = new ResizeObserver(fit);
    size.observe(box);

    const spot = (event: PointerEvent | MouseEvent) => {
      const { left, top } = box.getBoundingClientRect();
      return [event.clientX - left, event.clientY - top] as const;
    };
    const onMove = (event: PointerEvent) => {
      if (!field || event.pointerType !== "mouse" || !running()) return;
      const [x, y] = spot(event);
      field.stir(x, y);
      footer.style.cursor = field.onKey(x, y) ? "pointer" : "";
    };
    const onClick = (event: MouseEvent) => {
      if (field && running() && field.onKey(...spot(event))) field.press(clock);
    };
    const onCalm = () => {
      setLive(field !== null && !calm.matches);
      if (near) void open();
      start();
    };
    const onLost = (event: Event) => {
      event.preventDefault();
      field = null;
      setLive(false);
    };

    wake.current = start;
    footer.addEventListener("pointermove", onMove);
    footer.addEventListener("click", onClick);
    document.addEventListener("visibilitychange", start);
    calm.addEventListener("change", onCalm);
    sheet.addEventListener("webglcontextlost", onLost);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      watch.disconnect();
      size.disconnect();
      footer.removeEventListener("pointermove", onMove);
      footer.removeEventListener("click", onClick);
      document.removeEventListener("visibilitychange", start);
      calm.removeEventListener("change", onCalm);
      sheet.removeEventListener("webglcontextlost", onLost);
      footer.style.cursor = "";
      field?.dispose();
      field = null;
    };
  }, [tone]);

  const hold = () => {
    paused.current = !paused.current;
    setHeld(paused.current);
    wake.current();
  };

  return (
    <>
      <div ref={scene} className="tm-wheat" data-live={live ? "" : undefined} aria-hidden="true">
        <img
          className="tm-wheat-still"
          src={`/assets/footer-still-${tone}.webp`}
          alt=""
          width={1536}
          height={tone === "dark" ? 816 : 772}
          loading="lazy"
          decoding="async"
        />
        <canvas ref={canvas} className="tm-wheat-canvas" />
      </div>
      {live ? (
        <button type="button" className="tm-wheat-hold" onClick={hold} aria-label={held ? "Play the footer motion" : "Pause the footer motion"}>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
            {held ? <path d="M5 3.2v9.6L13 8z" /> : <path d="M4.5 3.5h2.5v9H4.5zM9 3.5h2.5v9H9z" />}
          </svg>
        </button>
      ) : null}
    </>
  );
}
