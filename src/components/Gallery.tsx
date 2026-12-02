import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { album, couple, noNazar } from "../content";
import { dwell, useReducedMotion } from "../useScrollProgress";
import { SectionHeading } from "./SectionHeading";

const n = album.length;
/** Page scroll (svh) the No Nazar message takes to fade away before the photos come in. */
const INTRO_SVH = 90;
/** Catch-up time constant (ms) that eases the row after each scroll step; it settles exactly on the scroll position. */
const SCRUB_MS = 150;
/** Page scroll (px) per pixel the row slides: on a phone about one full swipe up moves to the next photo. */
const SCROLL_PER_PX = 2.2;
/** Phones show one frame per screen and rest on each; wider screens slide the row continuously. */
const NARROW_QUERY = "(max-width: 639px)";
/** Cord length (px) per frame: frames hang at different heights, and a longer cord swings more slowly. */
const HANG = [118, 150, 96, 136, 108, 160, 92, 142];
const MAX_ANGLE = 20;
const MAX_YAW = 26;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const alt = (i: number) => `${couple.groom} and ${couple.bride}, ${album[i].tag}`;

/** A glass nazar bead: cobalt glass, white ring, sky-blue iris, dark pupil, glints and a gold rim. */
function NazarBead() {
  return (
    <svg viewBox="0 0 64 64" className="w-16 drop-shadow-[0_8px_14px_rgba(20,40,110,0.35)] sm:w-20" aria-hidden="true">
      <defs>
        <radialGradient id="nazar-cobalt" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#5A8FEA" />
          <stop offset="0.55" stopColor="#1F4FB8" />
          <stop offset="1" stopColor="#102C72" />
        </radialGradient>
        <radialGradient id="nazar-sky" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#A9DCF7" />
          <stop offset="1" stopColor="#3A97D6" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="url(#nazar-cobalt)" stroke="var(--gold-muted)" strokeWidth="2" />
      <circle cx="32" cy="32" r="18.5" fill="#FBF6EA" />
      <circle cx="32" cy="32" r="12.5" fill="url(#nazar-sky)" />
      <circle cx="32" cy="32" r="6.5" fill="#0E1A33" />
      <ellipse cx="22" cy="19" rx="7" ry="3.4" fill="#fff" opacity="0.6" transform="rotate(-35 22 19)" />
    </svg>
  );
}

/**
 * Where the page is in the pinned section: `intro` (0–1) through the No Nazar message's stretch of scroll, then
 * `row` (0–1) through the photos.
 */
function progressOf(el: HTMLElement) {
  const vh = window.innerHeight;
  const rect = el.getBoundingClientRect();
  const introPx = (INTRO_SVH / 100) * vh;
  return {
    intro: clamp(-rect.top / introPx, 0, 1),
    row: clamp((-rect.top - introPx) / Math.max(1, rect.height - vh - introPx), 0, 1),
  };
}

function Lightbox({ index, onClose, onStep }: { index: number; onClose: () => void; onStep: (step: number) => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const swipe = useRef<number | null>(null);
  // the latest handlers, so the keyboard listener and scroll lock are set up once per opening
  const handlers = useRef({ onClose, onStep });
  handlers.current = { onClose, onStep };

  useEffect(() => {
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
    };
  }, []);

  const photo = album[index];
  const arrow = "grid size-11 place-items-center rounded-full border border-gold/60 bg-cream/15 text-gold-light backdrop-blur-sm transition-colors hover:bg-cream/25";
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${n}`}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-royal-burgundy/90 px-4 backdrop-blur-md [animation:fade-in_0.4s_ease_both]"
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
      <figure key={index} className="bg-ivory p-2 pb-8 shadow-[0_30px_60px_-20px_rgba(13,9,10,0.6)] [animation:fade-in_0.5s_ease_both] sm:p-3 sm:pb-10">
        <img src={photo.src} alt={alt(index)} className="max-h-[78svh] w-auto max-w-[88vw] select-none object-contain" draggable={false} />
      </figure>
      <div className="mt-5 flex items-center gap-6 text-gold-light">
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
 * The album as framed photographs hanging in a horizontal row from a turned maroon rail, each on two silk cords
 * from a gold ring. The section pins while the page scrolls past it. First a "No Nazar" message with a glass bead
 * fills the screen and, as the guest scrolls, floats up, softens and fades; the heading and the first photo come
 * in as it goes. Then the vertical scroll carries the row sideways (on phones each frame rests in the middle for
 * a stretch before the next slides in); as it moves, every frame sways like a pendulum on its own cord length and
 * twists a little, showing the depth of its moulding, then settles back to a slow idle drift. Tapping a frame
 * opens the photo full screen.
 */
export function Gallery() {
  const [open, setOpen] = useState<number | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const unitRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bodyRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [edge, setEdge] = useState({ start: true, end: false });
  /** how far (px) the row slides end to end; the section is pinned for that much page scroll */
  const [travel, setTravel] = useState(0);
  const reduced = useReducedMotion();

  const close = () => {
    setOpen(null);
    lastTrigger.current?.focus();
  };
  const step = (by: number) => setOpen((i) => (i === null ? i : (i + by + n) % n));

  // pendulums: each frame lags the rail's movement, springs back, and drifts gently at rest
  useEffect(() => {
    const sc = scrollerRef.current;
    if (!sc || reduced) return;
    const frames = album.map((_, i) => ({
      angle: 0,
      vel: 0,
      yaw: 0,
      yawVel: 0,
      stiffness: 0.02 * (130 / (HANG[i % HANG.length] + 90)),
      damping: 0.93 + (i % 3) * 0.01,
      gain: 0.55 + ((i * 7) % 5) * 0.08,
      idleAmp: 0.5 + (i % 2) * 0.35,
      idleYawAmp: 6 + (i % 3) * 1.5,
      idleFreq: 0.4 + ((i * 3) % 4) * 0.1,
      idlePhase: i * 1.7,
    }));
    let raf = 0;
    let last = 0;
    let acc = 0;
    let lastLeft = sc.scrollLeft;
    let v = 0;
    // the springs are tuned per 60 Hz step; fixed steps keep them the same on faster screens
    const STEP = 1000 / 60;
    const tick = (now: number) => {
      acc += last ? Math.min(100, now - last) : STEP;
      last = now;
      while (acc >= STEP) {
        acc -= STEP;
        const left = sc.scrollLeft;
        v += (left - lastLeft - v) * 0.35;
        lastLeft = left;
        for (const f of frames) {
          f.vel += (clamp(v * 0.85 * f.gain, -MAX_ANGLE, MAX_ANGLE) - f.angle) * f.stiffness;
          f.vel *= f.damping;
          f.angle += f.vel;
          f.yawVel += (clamp(-v * 1.1 * f.gain, -MAX_YAW, MAX_YAW) - f.yaw) * f.stiffness * 1.4;
          f.yawVel *= f.damping;
          f.yaw += f.yawVel;
        }
      }
      const t = now / 1000;
      frames.forEach((f, i) => {
        const idle = Math.sin(t * f.idleFreq + f.idlePhase) * f.idleAmp;
        const idleYaw = Math.sin(t * f.idleFreq * 0.8 + f.idlePhase + 1.3) * f.idleYawAmp;
        const unit = unitRefs.current[i];
        const body = bodyRefs.current[i];
        if (unit) unit.style.transform = `rotate(${(f.angle + idle).toFixed(3)}deg)`;
        if (body) body.style.transform = `rotateY(${(f.yaw + idleYaw).toFixed(2)}deg)`;
      });
      raf = requestAnimationFrame(tick);
    };
    // swing only while the gallery is on (or near) the screen
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !raf) {
          // resync, or a stale position would read as a huge flick and throw every frame to its limit
          lastLeft = sc.scrollLeft;
          v = 0;
          last = 0;
          raf = requestAnimationFrame(tick);
        } else if (!entry.isIntersecting && raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(sc);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [reduced]);

  // arrows fade out at either end of the row
  useEffect(() => {
    const sc = scrollerRef.current;
    if (!sc) return;
    const update = () => setEdge({ start: sc.scrollLeft < 8, end: sc.scrollLeft > sc.scrollWidth - sc.clientWidth - 8 });
    update();
    sc.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      sc.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  /** One frame's pitch: from one frame's left edge to the next. */
  const pitch = () => {
    const [a, b] = unitRefs.current;
    return a && b ? b.offsetLeft - a.offsetLeft : 320;
  };

  useLayoutEffect(() => {
    const sc = scrollerRef.current;
    if (!sc) return;
    const measure = () => setTravel(Math.max(0, sc.scrollWidth - sc.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(sc);
    if (sc.firstElementChild) ro.observe(sc.firstElementChild);
    return () => ro.disconnect();
  }, []);

  /** The row's offset for a page-scroll progress through the pinned section. */
  const rowAt = (p: number) => {
    const pt = pitch();
    if (!travel || !window.matchMedia(NARROW_QUERY).matches) return p * travel;
    return Math.min(travel, dwell(p * (travel / pt)) * pt);
  };
  const rowAtRef = useRef(rowAt);
  rowAtRef.current = rowAt;

  // the page's scroll position slides the row (smoothed a little for wheel steps); at rest nothing runs
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let shown = -1;
    const target = () => {
      const el = sectionRef.current;
      if (!el) return 0;
      const { intro, row } = progressOf(el);
      // the message is gone by 55% of its stretch; the story comes in from 45% and is all there by 85%
      el.style.setProperty("--nazar-out", clamp((intro - 0.05) / 0.5, 0, 1).toFixed(3));
      el.style.setProperty("--story-in", clamp((intro - 0.45) / 0.4, 0, 1).toFixed(3));
      return rowAtRef.current(row);
    };
    const tick = (now: number) => {
      const sc = scrollerRef.current;
      if (!sc) return;
      const t = target();
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      shown = shown < 0 ? t : shown + (t - shown) * (1 - Math.exp(-dt / SCRUB_MS));
      if (Math.abs(t - shown) < 0.3) shown = t;
      sc.scrollLeft = shown;
      if (shown !== t) raf = requestAnimationFrame(tick);
      else {
        raf = 0;
        last = 0;
      }
    };
    const kick = () => {
      raf ||= requestAnimationFrame(tick);
    };
    kick();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
    };
  }, [travel]);

  /** Scrolls the page to where the row stands one frame further along (`dir` = 1) or back (-1). */
  const go = (dir: number) => {
    const el = sectionRef.current;
    const sc = scrollerRef.current;
    if (!el || !sc || !travel) return;
    const pt = pitch();
    const k = clamp(Math.round(sc.scrollLeft / pt) + dir, 0, Math.ceil(travel / pt));
    const p = window.matchMedia(NARROW_QUERY).matches ? Math.min(1, (k * pt) / travel) : Math.min(travel, k * pt) / travel;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const introPx = (INTRO_SVH / 100) * window.innerHeight;
    window.scrollTo({ top: top + introPx + p * (el.offsetHeight - window.innerHeight - introPx), behavior: "smooth" });
  };

  const arrow =
    "grid size-11 place-items-center rounded-full border border-gold/60 bg-cream/80 text-maroon-deep shadow-sm transition-opacity hover:bg-cream disabled:pointer-events-none disabled:opacity-0";

  return (
    <section
      ref={sectionRef}
      aria-label="Our Story"
      className="relative z-10"
      style={{ height: `calc(100svh + ${INTRO_SVH}svh + ${travel * SCROLL_PER_PX}px)`, "--nazar-out": 0, "--story-in": 0 } as CSSProperties}
    >
      {/* pinned: the heading, the row and the arrows, kept clear of the bottom navigation */}
      <div className="sticky top-0 flex h-svh flex-col justify-center pb-[84px] pt-2 sm:pb-24">
        {/* first, No Nazar: it floats up, softens and fades as the guest scrolls into the story */}
        <div
          className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 pb-[84px] text-center sm:pb-24"
          style={{
            opacity: "calc(1 - var(--nazar-out))",
            transform: "translateY(calc(var(--nazar-out) * -50px))",
            filter: "blur(calc(var(--nazar-out) * 6px))",
          }}
        >
          <NazarBead />
          <p className="whitespace-nowrap font-swash text-[clamp(3.6rem,17vw,6.5rem)] leading-none text-maroon">{noNazar.text}</p>
          <p className="eyebrow text-maroon/60">{noNazar.hint}</p>
        </div>

        <div className="flex flex-col justify-center" style={{ opacity: "var(--story-in)", transform: "translateY(calc((1 - var(--story-in)) * 24px))" }}>
        <div className="px-5">
          <SectionHeading eyebrow="Moments we treasure" title="Our Story" className="mb-0 sm:mb-4" />
        </div>

        {/* slid only by the page's scroll; on phones the frames and their cords shrink to fit a screen's height */}
        <div
          ref={scrollerRef}
          className="relative overflow-hidden [--frame-w:min(72vw,300px,calc((100svh-430px)*0.72))] [--hang-scale:0.55] sm:[--frame-w:min(72vw,300px,calc((100svh-520px)*0.72))] sm:[--hang-scale:1]"
        >
          {/* phones: one frame per screen; wider screens: an even gap and frames running off both sides */}
          <div className="relative flex w-max min-w-full items-start gap-[calc(100vw-var(--frame-w))] px-[calc(50vw-var(--frame-w)/2)] pb-6 pt-8 sm:gap-24 sm:px-[max(5vw,calc(50vw-var(--frame-w)*1.6))] sm:pb-14 sm:pt-10">
            {/* the rail runs the whole row, edge to edge */}
            <div aria-hidden="true" className="gallery-rail pointer-events-none absolute inset-x-0 top-8 z-[1] h-2.5 rounded-full sm:top-10" />
            {album.map((photo, i) => (
              <div
                key={photo.src}
                ref={(el) => {
                  unitRefs.current[i] = el;
                }}
                className="gframe"
                style={{ "--hang": `calc(${HANG[i % HANG.length]}px * var(--hang-scale))` } as CSSProperties}
              >
                <span className="gframe__hook" aria-hidden="true" />
                <svg className="gframe__cord" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  <path d="M50 0L0 100M50 0L100 100" />
                  <path className="gframe__twist" d="M50 0L0 100M50 0L100 100" />
                </svg>
                <div
                  ref={(el) => {
                    bodyRefs.current[i] = el;
                  }}
                  className="gframe__body"
                >
                  <span className="gframe__side gframe__side--top" />
                  <span className="gframe__side gframe__side--right" />
                  <span className="gframe__side gframe__side--bottom" />
                  <span className="gframe__side gframe__side--left" />
                  <div className="gframe__face">
                    <div className="gframe__lip">
                      <button
                        type="button"
                        onClick={(e) => {
                          lastTrigger.current = e.currentTarget;
                          setOpen(i);
                        }}
                        aria-label={`Open ${alt(i)}`}
                        className="block w-full cursor-zoom-in text-left focus-visible:outline-2 focus-visible:outline-gold"
                      >
                        <figure className="gframe__mat">
                          <div className="gframe__photo">
                            <img src={photo.src} alt="" loading="lazy" draggable={false} style={{ objectPosition: photo.focus }} />
                          </div>
                          <figcaption className="gframe__caption">{photo.tag}</figcaption>
                        </figure>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-center gap-5">
          <button type="button" disabled={edge.start} onClick={() => go(-1)} aria-label="Previous photos" className={arrow}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
          <p className="eyebrow text-maroon/60">Scroll to see more</p>
          <button type="button" disabled={edge.end} onClick={() => go(1)} aria-label="More photos" className={arrow}>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
        </div>
        </div>

      {/* portalled to <body>: the section's own stacking context would otherwise keep it under the navigation */}
      {open !== null && createPortal(<Lightbox index={open} onClose={close} onStep={step} />, document.body)}
    </section>
  );
}
