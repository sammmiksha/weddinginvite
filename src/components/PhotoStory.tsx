import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { album, couple } from "../content";
import { ramp, useReducedMotion, useScrollProgress } from "../useScrollProgress";

const n = album.length;
/** Scroll distance per photo, in svh: one beat for its line, one for its photo. */
const FRAME_SVH = 90;
/** Extra scroll (in photos) after the last one, where the row of every photo comes up. */
const END = 0.5;
const alt = (i: number) => `${couple.groom} and ${couple.bride}, ${album[i].tag}`;
const pad = (k: number) => String(k).padStart(2, "0");

/** Caption words; *starred* ones are set in the gold italic face. */
const words = (rows: string[]) =>
  rows.map((row) =>
    row
      .split(/(\*[^*]+\*)/)
      .filter(Boolean)
      .flatMap((part) =>
        part.startsWith("*") ? [{ text: part.slice(1, -1), accent: true }] : part.trim().split(/\s+/).filter(Boolean).map((text) => ({ text, accent: false })),
      ),
  );

function Caption({ rows, at }: { rows: string[]; at: (k: number) => number }) {
  let k = 0;
  return (
    <p className="text-center font-display text-[2.3rem] font-light uppercase leading-[1.05] tracking-[0.04em] text-cream [text-shadow:0_2px_18px_rgba(0,0,0,0.45)] sm:text-[3.3rem]">
      {words(rows).map((row, r) => (
        <span key={r} className="block">
          {row.map((w) => {
            const s = at(k++);
            return (
              <span key={k} className="inline-block pb-[0.2em] align-top [margin-bottom:-0.2em]" style={{ margin: "0 0.12em", clipPath: "inset(-80% -60% 0 -60%)" }}>
                <span
                  className={`inline-block ${w.accent ? "normal-case italic text-gold-light" : ""}`}
                  style={{ transform: `translateY(${(1 - s) * 105}%) rotate(${(1 - s) * 4}deg)`, opacity: Math.min(1, s * 2) }}
                >
                  {w.text}
                </span>
              </span>
            );
          })}
        </span>
      ))}
    </p>
  );
}

function Lightbox({ index, onClose, onStep }: { index: number; onClose: () => void; onStep: (step: number) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<number | null>(null);
  // the latest handlers, so the keyboard listener and scroll lock are set up once per opening
  const handlers = useRef({ onClose, onStep });
  handlers.current = { onClose, onStep };

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handlers.current.onClose();
      else if (e.key === "ArrowRight") handlers.current.onStep(1);
      else if (e.key === "ArrowLeft") handlers.current.onStep(-1);
    };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);

  const arrow = "grid size-11 place-items-center rounded-full border border-gold/60 bg-cream/15 text-gold-light backdrop-blur-sm transition-colors hover:bg-cream/25";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${n}`}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-maroon-deep/90 px-4 backdrop-blur-md [animation:fade-in_0.4s_ease_both]"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      onPointerDown={(e) => (swipe.current = e.clientX)}
      onPointerUp={(e) => {
        if (swipe.current === null) return;
        const dx = e.clientX - swipe.current;
        swipe.current = null;
        if (Math.abs(dx) > 50) onStep(dx < 0 ? 1 : -1);
      }}
    >
      <button ref={closeRef} type="button" onClick={onClose} aria-label="Close photo" className={`absolute right-4 top-4 ${arrow}`}>
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
      <figure key={index} className="flex flex-col items-center [animation:fade-in_0.5s_ease_both]">
        <img src={album[index].src} alt={alt(index)} className="max-h-[74svh] w-auto max-w-[88vw] select-none rounded-[18px] object-contain shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)]" draggable={false} />
        <figcaption className="mt-3 font-swash text-2xl text-gold-light">{album[index].tag}</figcaption>
      </figure>
      <div className="mt-4 flex items-center gap-6 text-gold-light">
        <button type="button" onClick={() => onStep(-1)} aria-label="Previous photo" className={arrow}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <span className="font-display text-lg tabular-nums lining-nums">
          {index + 1} / {n}
        </span>
        <button type="button" onClick={() => onStep(1)} aria-label="Next photo" className={arrow}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>
    </div>
  );
}

/**
 * Our story and the album in one: the screen holds while each photo's line rises word by word on the deep maroon
 * ground, then the photo comes up into focus behind it and the line settles to the foot of the frame. After the
 * last photo a row of every photo comes up; any of them (or the photo on screen) opens full screen.
 */
export function PhotoStory() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const [open, setOpen] = useState<number | null>(null);
  const p = useScrollProgress(ref) * (n + END);
  const current = Math.max(0, Math.min(n - 1, Math.floor(p)));
  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + n) % n));
  const lightbox = open !== null && createPortal(<Lightbox index={open} onClose={() => setOpen(null)} onStep={step} />, document.body);

  if (reduced) {
    return (
      <section className="relative z-10 mx-auto w-full max-w-md space-y-12 px-6 pb-20" aria-label="Our story">
        {album.map((frame, i) => (
          <figure key={frame.src}>
            <figcaption className="mb-4 [&_p]:text-maroon-deep [&_p]:[text-shadow:none]">
              <Caption rows={frame.caption} at={() => 1} />
            </figcaption>
            <button type="button" onClick={() => setOpen(i)} aria-label={`Open ${alt(i)}`} className="block w-full cursor-zoom-in">
              <img src={frame.src} alt="" loading="lazy" className="aspect-[3/4] w-full rounded-[28px] object-cover" style={{ objectPosition: frame.focus }} />
            </button>
          </figure>
        ))}
        {lightbox}
      </section>
    );
  }

  // the row of every photo, once the last line has gone
  const end = ramp(p, n - 0.05, n + 0.3);

  return (
    <section ref={ref} className="relative z-10" style={{ height: `${(n + END) * FRAME_SVH + 100}svh` }} aria-label="Our story">
      <div className="sticky top-0 h-svh">
        <div className="relative mx-auto h-full w-full max-w-[62svh] overflow-hidden bg-[radial-gradient(ellipse_at_50%_40%,oklch(0.36_0.12_25),oklch(0.22_0.08_22))] sm:rounded-[32px] sm:shadow-[0_30px_80px_-30px_rgba(60,20,10,0.8)]">
          {album.map((frame, i) => {
            const t = p - i;
            const last = i === n - 1;
            // the photo comes up after its line, and goes before the next line
            const e = ramp(t, 0.3, 0.6);
            const out = last ? 0 : ramp(t, 0.86, 0.98);
            const shown = e * (1 - out);
            if (shown <= 0) return null;
            const zoom = ramp(t, 0.3, 1.2);
            return (
              <button
                key={frame.src}
                type="button"
                tabIndex={i === current ? 0 : -1}
                onClick={() => setOpen(i)}
                aria-label={`Open ${alt(i)}`}
                className="absolute inset-0 block cursor-zoom-in"
                style={{ zIndex: i, opacity: shown }}
              >
                <img
                  src={frame.src}
                  alt=""
                  loading={i < 2 ? "eager" : "lazy"}
                  className="h-full w-full object-cover will-change-transform"
                  style={{
                    filter: `${e < 1 ? `blur(${(1 - e) * 12}px) ` : ""}brightness(${1 - end * 0.35})`,
                    objectPosition: frame.focus,
                    transformOrigin: frame.focus,
                    transform: `translateY(${(1 - e) * 5}%) scale(${1.1 - 0.07 * e + 0.05 * zoom})`,
                  }}
                />
              </button>
            );
          })}
          <div className="pointer-events-none absolute inset-0 z-20 bg-[linear-gradient(to_top,rgba(30,8,10,0.88)_0%,rgba(30,8,10,0.5)_32%,transparent_58%),linear-gradient(to_bottom,rgba(30,8,10,0.45),transparent_18%)]" />

          <div className="pointer-events-none absolute inset-x-6 top-6 z-30">
            <p className="eyebrow text-cream/85">
              Our Story
              <span className="ml-3 tabular-nums text-cream/60">
                {pad(current + 1)} / {pad(n)}
              </span>
            </p>
            <div className="mt-2 h-px w-full rounded-full bg-cream/20">
              <div className="h-full origin-left bg-gold-light" style={{ transform: `scaleX(${Math.min(1, p / n)})` }} />
            </div>
          </div>

          {album.map((frame, i) => {
            const t = p - i;
            const last = i === n - 1;
            if (t < 0 || (!last && t >= 1)) return null;
            const out = last ? 1 - end : 1 - ramp(t, 0.82, 0.94);
            // the line rises in the middle of the frame, then settles to its foot as the photo arrives
            const settle = ramp(t, 0.3, 0.6);
            return (
              <div
                key={frame.src}
                className="pointer-events-none absolute inset-x-0 bottom-0 z-30 px-7 pb-28 sm:px-10"
                style={{ transform: `translateY(calc(${-(1 - settle).toFixed(4)} * (50svh - 12rem)))` }}
              >
                <Caption rows={frame.caption} at={(k) => ramp(t, 0.02 + k * 0.03, 0.12 + k * 0.03) * out} />
              </div>
            );
          })}

          {/* every photo in a row, to open any of them */}
          <div
            className="absolute inset-x-0 bottom-0 z-40 px-5 pb-28 sm:px-8"
            style={{ opacity: end, transform: `translateY(${(1 - end) * 24}px)`, pointerEvents: end > 0.5 ? "auto" : "none", visibility: end > 0 ? "visible" : "hidden" }}
          >
            <p className="mb-3 text-center font-swash text-3xl text-gold-light">Moments we treasure</p>
            <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
              {album.map((frame, i) => (
                <button
                  key={frame.src}
                  type="button"
                  onClick={() => setOpen(i)}
                  aria-label={`Open ${alt(i)}`}
                  className="overflow-hidden rounded-md ring-1 ring-gold/50 transition hover:ring-gold-light focus-visible:outline-2 focus-visible:outline-gold"
                >
                  <img src={frame.src} alt="" loading="lazy" className="aspect-[3/4] w-full object-cover" style={{ objectPosition: frame.focus }} />
                </button>
              ))}
            </div>
            <p className="eyebrow mt-3 text-center text-cream/60">Tap a photo to open it</p>
          </div>
        </div>
      </div>
      {lightbox}
    </section>
  );
}
