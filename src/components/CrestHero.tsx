import { useEffect, useRef, type ReactNode } from "react";
import { assets, hashtag } from "../content";
import { useReducedMotion } from "../useScrollProgress";
import { SplitText } from "./Motion";
import { VenueScene } from "./VenueScene";

/** Small gold scroll either side of the hashtag. */
export function Flourish({ mirrored = false }: { mirrored?: boolean }) {
  return (
    <svg viewBox="-60 -12 64 24" className={`h-4 w-10 shrink-0 sm:h-5 sm:w-12 ${mirrored ? "-scale-x-100" : ""}`} aria-hidden="true">
      <path
        d="M0 0C-9 -6 -20 -6 -29 0C-35 4 -42 3.5 -46 -1C-42 -6 -35 -5 -32 -1M-29 0C-33 5 -41 7 -48 4"
        fill="none"
        stroke="var(--gold)"
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      <path d="M-52 0L-55 -2.6L-58 0L-55 2.6Z" fill="var(--gold)" />
      <circle cx="2.5" cy="0" r="1.6" fill="var(--gold)" />
    </svg>
  );
}

/** Blush petals drifting down across the hero: CSS only, a dozen at most. */
const PETALS = Array.from({ length: 12 }, (_, i) => ({
  left: (i * 37 + 11) % 100,
  size: 9 + ((i * 7) % 8),
  duration: 13 + ((i * 5) % 9),
  delay: -((i * 2.3) % 14),
  sway: 18 + ((i * 11) % 26),
  hue: i % 3,
}));
const PETAL_TONES = ["#F2C4C6", "#E7A9B1", "#F7DCD9"];

/**
 * Desktop pointer parallax: writes --px/--py (−1…1, eased) on the stage so CSS can tilt the crest a few degrees,
 * shift the glow behind it, and slide the light across the artwork. Only on fine pointers
 * with motion allowed; phones keep the crest still and centred.
 */
function useParallax(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let tx = 0;
    let ty = 0;
    let x = 0;
    let y = 0;
    let raf = 0;
    const step = () => {
      x += (tx - x) * 0.08;
      y += (ty - y) * 0.08;
      el.style.setProperty("--px", x.toFixed(4));
      el.style.setProperty("--py", y.toFixed(4));
      raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.001 ? requestAnimationFrame(step) : 0;
    };
    const onMove = (e: PointerEvent) => {
      tx = (e.clientX / window.innerWidth) * 2 - 1;
      ty = (e.clientY / window.innerHeight) * 2 - 1;
      raf ||= requestAnimationFrame(step);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", onMove);
      cancelAnimationFrame(raf);
    };
  }, [ref, enabled]);
}

/**
 * Scroll depth: writes --sy (how far the page has scrolled into the hero, px) so the venue's far layers trail the
 * crest as it leaves. Only while the hero is on screen, at most once a frame.
 */
function useScrollDepth(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let raf = 0;
    const write = () => {
      raf = 0;
      el.style.setProperty("--sy", `${Math.min(window.scrollY, window.innerHeight * 1.2).toFixed(1)}px`);
    };
    const onScroll = () => {
      if (!raf && window.scrollY < window.innerHeight * 1.3) raf = requestAnimationFrame(write);
    };
    write();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [ref, enabled]);
}

/**
 * The full first screen of the invitation, built around the couple's crest. After the envelope opens: a warm
 * glow gathers, the crest rises into place and floats, petals begin to drift, and the hashtag is written in;
 * `children` (the Ladkewaale / Ladkiwaale choice) follows on the same screen, no scrolling needed.
 */
export function CrestHero({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  useParallax(stageRef, !reduced);
  useScrollDepth(stageRef, !reduced);

  return (
    <section
      ref={stageRef}
      id="home"
      aria-label="Koshal and Krishna's wedding crest"
      className="crest-stage relative z-10 flex min-h-svh flex-col items-center justify-center overflow-hidden px-2 pb-8 pt-10 text-center"
    >
      {/* the royal courtyard and the mandap that frames the crest */}
      <VenueScene />

      {!reduced && (
        <div aria-hidden="true" className="petals pointer-events-none absolute inset-0">
          {PETALS.map((p, i) => (
            <span
              key={i}
              className="petal"
              style={
                {
                  left: `${p.left}%`,
                  width: p.size,
                  height: p.size * 0.72,
                  background: PETAL_TONES[p.hue],
                  animationDuration: `${p.duration}s`,
                  animationDelay: `${p.delay}s`,
                  "--sway": `${p.sway}px`,
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}

      {/* Ganesh on an ivory medallion at the centre of the mandap's cornice */}
      <img
        src={assets.decor.ganesh}
        alt="Shree Ganeshaya Namah"
        className="relative h-16 w-auto animate-focus-in rounded-full bg-[radial-gradient(closest-side,rgba(251,247,239,0.97)_62%,rgba(251,247,239,0.7)_80%,transparent)] px-5 [animation-delay:0.3s]"
      />

      <div className="relative mt-2 w-[min(100vw,calc(100svh-330px),720px)]">
        {/* the warm light that gathers behind the crest before it arrives */}
        <div
          aria-hidden="true"
          className="crest-depth-mid crest-glow pointer-events-none absolute -inset-[10%] rounded-full bg-[radial-gradient(closest-side,rgba(255,250,236,0.9),rgba(250,236,206,0.4)_60%,transparent)]"
        />
        {/* the crest's paint, lifted off its paper: it lands on the page's own paper */}
        <div className="crest-float relative">
          <div className="crest-tilt crest-rise relative">
            <img
              src={assets.decor.crest}
              alt="Koshal and Krishna's wedding crest: Lord Shiva and Parvati above the K·क monogram, framed by flowers and the things they love, with the words Together in every view, forever in every vow"
              className="block h-auto w-full"
            />
            {/* light that slides across the artwork with the pointer (desktop) */}
            <div aria-hidden="true" className="crest-light pointer-events-none absolute inset-0" />
          </div>
        </div>
      </div>

      <p className="relative mt-1 flex items-center justify-center gap-3 font-display text-2xl italic tracking-wide text-forest sm:text-3xl">
        <Flourish />
        <SplitText text={hashtag} by="char" delay={2.9} stagger={0.04} />
        <Flourish mirrored />
      </p>

      {children}
    </section>
  );
}
