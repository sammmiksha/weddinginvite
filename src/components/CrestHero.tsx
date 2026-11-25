import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { assets, hashtag } from "../content";
import { useReducedMotion } from "../useScrollProgress";
import { SplitText } from "./Motion";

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

/** Soft white clouds in the sky above the venue, drifting very slowly; most sit around the crest, not behind it. */
const SKY_CLOUDS = [
  { left: "-4%", top: "5%", w: "34%", o: 0.9, dur: 110, delay: -30 },
  { left: "68%", top: "3%", w: "36%", o: 0.85, dur: 130, delay: -70 },
  { left: "-6%", top: "38%", w: "28%", o: 0.75, dur: 120, delay: -50 },
  { left: "76%", top: "44%", w: "30%", o: 0.75, dur: 100, delay: -20 },
  { left: "34%", top: "14%", w: "22%", o: 0.45, dur: 140, delay: -90 },
];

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
 * The first screen of the invitation: the couple's crest floating in the sky above a royal mandap. After the
 * envelope opens: the sky gathers, the crest rises into place and floats, petals begin to drift, the hashtag is
 * written in, and the venue painting rises beneath it — its sky runs up behind the crest, the mandap stands just
 * under the hashtag, and `children` (the Ladkewaale / Ladkiwaale choice) rest on its lotus pool.
 */
export function CrestHero({ children }: { children: ReactNode }) {
  const stageRef = useRef<HTMLElement>(null);
  const venueRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  useParallax(stageRef, !reduced);

  // the painted sky above the painting reaches down through the painting's faded top edge (14% of its height),
  // so the painting melts into it with no parchment showing between them
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const venue = venueRef.current;
    if (!stage || !venue) return;
    const measure = () => stage.style.setProperty("--venue-top", `${venue.offsetTop + venue.offsetHeight * 0.14}px`);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => ro.disconnect();
  }, []);

  return (
    <section
      ref={stageRef}
      id="home"
      aria-label="Koshal and Krishna's wedding crest"
      className="crest-stage relative z-10 flex min-h-svh flex-col items-center overflow-hidden px-2 pb-8 pt-10 text-center"
    >
      {/* the painting's sky, carried up behind Ganesh and the crest */}
      <div aria-hidden="true" className="venue-sky">
        {SKY_CLOUDS.map((c, i) => (
          <span key={i} className="sky-cloud" style={{ left: c.left, top: c.top, width: c.w, opacity: c.o, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }} />
        ))}
      </div>

      {!reduced && (
        <div aria-hidden="true" className="petals pointer-events-none absolute inset-0 z-20">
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

      <img
        src={assets.decor.ganesh}
        alt="Shree Ganeshaya Namah"
        className="relative z-10 h-16 w-auto animate-focus-in [animation-delay:0.3s]"
      />

      <div className="relative z-10 mt-2 w-[min(100vw,calc(100svh-330px),720px)]">
        {/* faint daylight that gathers behind the crest before it arrives: sky-white, not paper, so the crest reads
            as painted on the sky */}
        <div
          aria-hidden="true"
          className="crest-depth-mid crest-glow pointer-events-none absolute -inset-[6%] rounded-full bg-[radial-gradient(closest-side,rgba(255,255,255,0.32),rgba(255,255,255,0.1)_60%,transparent)]"
        />
        {/* the crest's paint, firmed up for the sky */}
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

      <p className="relative z-10 mt-1 flex items-center justify-center gap-3 font-display text-2xl italic tracking-wide text-forest sm:text-3xl">
        <Flourish />
        <SplitText text={hashtag} by="char" delay={2.9} stagger={0.04} />
        <Flourish mirrored />
      </p>

      {/* the venue: its sky slides up behind the crest so the mandap stands just below the hashtag */}
      <div ref={venueRef} aria-hidden="true" className="venue-photo">
        <picture>
          <source media="(max-width: 639px)" srcSet={assets.venue.phone} />
          <img
            src={assets.venue.wide[0]}
            srcSet={`${assets.venue.wide[0]} 1600w, ${assets.venue.wide[1]} 2400w`}
            sizes="92vw"
            alt=""
            decoding="async"
            className="block h-full w-full object-cover"
          />
        </picture>
      </div>

      {/* the choice of side rests on the lotus pool */}
      <div className="venue-choice relative z-10 flex w-full flex-col items-center">{children}</div>
    </section>
  );
}
