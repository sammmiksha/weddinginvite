import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { album, couple } from "../content";
import { useReducedMotion } from "../useScrollProgress";
import { SectionHeading } from "./SectionHeading";

const n = album.length;
/** Cord length (px) per frame: frames hang at different heights, and a longer cord swings more slowly. */
const HANG = [118, 150, 96, 136, 108, 160, 92, 142];
const MAX_ANGLE = 20;
const MAX_YAW = 26;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const alt = (i: number) => `${couple.groom} and ${couple.bride}, ${album[i].tag}`;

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
      <figure key={index} className="bg-[#FFFDF8] p-2 pb-8 shadow-[0_30px_60px_-20px_rgba(0,0,0,0.6)] [animation:fade-in_0.5s_ease_both] sm:p-3 sm:pb-10">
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
 * from a gold ring. The row scrolls sideways (swipe, drag with a mouse, or the arrows); as it moves, every frame
 * sways like a pendulum on its own cord length and twists a little, showing the depth of its moulding, then
 * settles back to a slow idle drift. Tapping a frame opens the photo full screen.
 */
export function Gallery() {
  const [open, setOpen] = useState<number | null>(null);
  const lastTrigger = useRef<HTMLButtonElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const unitRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bodyRefs = useRef<(HTMLDivElement | null)[]>([]);
  const drag = useRef<{ x: number; left: number; moved: number; id: number } | null>(null);
  const suppressClick = useRef(false);
  const [edge, setEdge] = useState({ start: true, end: false });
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
  const arrow =
    "grid size-11 place-items-center rounded-full border border-gold/60 bg-cream/80 text-maroon-deep shadow-sm transition-opacity hover:bg-cream disabled:pointer-events-none disabled:opacity-0";

  return (
    <section aria-label="Gallery" className="relative z-10 pb-16 sm:pb-24">
      <div className="px-5">
        <SectionHeading eyebrow="Moments we treasure" title="Gallery" className="mb-2 sm:mb-4" />
      </div>

      <div
        ref={scrollerRef}
        className="relative cursor-grab snap-x snap-mandatory overflow-x-auto overflow-y-hidden [scrollbar-width:none] active:cursor-grabbing sm:snap-none [&::-webkit-scrollbar]:hidden"
        style={{ "--frame-w": "min(72vw, 300px)" } as CSSProperties}
        // drag the row with a mouse; touch keeps the browser's own momentum swipe
        onPointerDown={(e) => {
          if (e.pointerType === "mouse") drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft, moved: 0, id: e.pointerId };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          d.moved = e.clientX - d.x;
          if (Math.abs(d.moved) > 5) {
            // capture only once it is a drag, so a plain click still reaches the frame
            if (!e.currentTarget.hasPointerCapture(d.id)) e.currentTarget.setPointerCapture(d.id);
            e.currentTarget.scrollLeft = d.left - d.moved;
          }
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && Math.abs(d.moved) > 5) {
            suppressClick.current = true;
            e.currentTarget.releasePointerCapture(d.id);
          }
        }}
        onPointerCancel={() => (drag.current = null)}
        onClickCapture={(e) => {
          if (!suppressClick.current) return;
          suppressClick.current = false;
          e.stopPropagation();
        }}
      >
        {/* phones: one frame per screen, snapping; wider screens: an even gap and frames running off both sides */}
        <div className="relative flex w-max min-w-full items-start gap-[calc(100vw-var(--frame-w))] px-[calc(50vw-var(--frame-w)/2)] pb-14 pt-10 sm:gap-24 sm:px-[max(5vw,calc(50vw-var(--frame-w)*1.6))]">
          {/* the rail runs the whole row, edge to edge */}
          <div aria-hidden="true" className="gallery-rail pointer-events-none absolute inset-x-0 top-10 z-[1] h-2.5 rounded-full" />
          {album.map((photo, i) => (
            <div
              key={photo.src}
              ref={(el) => {
                unitRefs.current[i] = el;
              }}
              className="gframe snap-center"
              style={{ "--hang": `${HANG[i % HANG.length]}px` } as CSSProperties}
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
        <button type="button" disabled={edge.start} onClick={() => scrollerRef.current?.scrollBy({ left: -pitch(), behavior: "smooth" })} aria-label="Previous photos" className={arrow}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="m15 6-6 6 6 6" />
          </svg>
        </button>
        <p className="eyebrow text-maroon/60">Swipe or drag</p>
        <button type="button" disabled={edge.end} onClick={() => scrollerRef.current?.scrollBy({ left: pitch(), behavior: "smooth" })} aria-label="More photos" className={arrow}>
          <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
            <path d="m9 6 6 6-6 6" />
          </svg>
        </button>
      </div>

      {/* portalled to <body>: the section's own stacking context would otherwise keep it under the navigation */}
      {open !== null && createPortal(<Lightbox index={open} onClose={close} onStep={step} />, document.body)}
    </section>
  );
}
