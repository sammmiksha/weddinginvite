// Preview: a "No Nazar" message that greets the guest at the start of Our Story and disappears as they scroll, gone
// by the time the first photo arrives. Not part of the invitation: open /preview/story.html on the dev server.
// Three ways for it to disappear; the page scroll drives each one, so it can be scrubbed back and forth.

import { StrictMode, useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { album, assets } from "../content";
import { SectionHeading } from "../components/SectionHeading";
import "../index.css";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** 0 → 1 as `p` runs from `a` to `b`. */
const span = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));

/** How far (0–1) the page has scrolled through the pinned section. */
function usePinnedProgress() {
  const ref = useRef<HTMLElement>(null);
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const read = () => {
      raf = 0;
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setP(clamp01(-r.top / Math.max(1, r.height - window.innerHeight)));
    };
    const kick = () => (raf ||= requestAnimationFrame(read));
    read();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", kick);
      window.removeEventListener("resize", kick);
    };
  }, []);
  return { ref, p };
}

/** The glassy nazar bead (option 1 from the No Nazar preview). */
function Bead({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 64 64" className="w-16 sm:w-20" style={style} aria-hidden="true">
      <defs>
        <radialGradient id="sb-cobalt" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#5A8FEA" />
          <stop offset="0.55" stopColor="#1F4FB8" />
          <stop offset="1" stopColor="#102C72" />
        </radialGradient>
        <radialGradient id="sb-sky" cx="40%" cy="35%" r="70%">
          <stop offset="0" stopColor="#A9DCF7" />
          <stop offset="1" stopColor="#3A97D6" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="29" fill="url(#sb-cobalt)" stroke="#C9A24A" strokeWidth="2" />
      <circle cx="32" cy="32" r="18.5" fill="#FBF6EA" />
      <circle cx="32" cy="32" r="12.5" fill="url(#sb-sky)" />
      <circle cx="32" cy="32" r="6.5" fill="#0E1A33" />
      <ellipse cx="22" cy="19" rx="7" ry="3.4" fill="#fff" opacity="0.6" transform="rotate(-35 22 19)" />
    </svg>
  );
}

const WORD = "No Nazar";

type Style = "fade" | "scatter" | "whisper";

/**
 * The message for a scroll progress `t` (0 = fully shown, 1 = gone):
 * fade: rises, blurs and fades together; scatter: each letter drifts away on its own like a petal;
 * whisper: the letters spread apart and fade while the bead shrinks to a point.
 */
function Message({ t, kind }: { t: number; kind: Style }) {
  const letters = [...WORD];
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 text-center">
      <Bead
        style={
          kind === "whisper"
            ? { transform: `scale(${1 - t})`, opacity: 1 - t }
            : kind === "scatter"
              ? { transform: `translateY(${-t * 120}px) rotate(${t * 90}deg)`, opacity: 1 - span(t, 0.2, 0.9) }
              : { transform: `translateY(${-t * 50}px)`, opacity: 1 - t, filter: `blur(${t * 6}px)` }
        }
      />
      <p
        className="whitespace-nowrap font-swash text-[clamp(3.6rem,17vw,6.5rem)] leading-none text-maroon"
        style={
          kind === "fade"
            ? { transform: `translateY(${-t * 50}px)`, opacity: 1 - t, filter: `blur(${t * 6}px)` }
            : kind === "whisper"
              ? { letterSpacing: `${t * 0.6}em`, opacity: 1 - t, filter: `blur(${t * 3}px)` }
              : undefined
        }
      >
        {kind === "scatter"
          ? letters.map((ch, i) => {
              // each letter leaves at its own moment and drifts its own way, turning like a falling petal
              const own = span(t, (i / letters.length) * 0.5, (i / letters.length) * 0.5 + 0.5);
              const dir = i % 2 ? 1 : -1;
              return (
                <span
                  key={i}
                  className="inline-block whitespace-pre"
                  style={{
                    transform: `translate(${dir * own * (40 + i * 9)}px, ${-own * (90 + (i % 3) * 40)}px) rotate(${dir * own * (60 + i * 15)}deg)`,
                    opacity: 1 - own,
                  }}
                >
                  {ch}
                </span>
              );
            })
          : WORD}
      </p>
      <p className="eyebrow text-maroon/60" style={{ opacity: 1 - span(t, 0, 0.35) }}>
        Scroll to begin our story
      </p>
    </div>
  );
}

/** The first photo, hanging from the rail as in Our Story. */
function FirstFrame({ t }: { t: number }) {
  const photo = album[0];
  return (
    <div
      className="gframe"
      style={
        {
          "--hang": "60px",
          opacity: t,
          transform: `translateY(${(1 - t) * -40}px) rotate(${(1 - t) * -6}deg)`,
        } as CSSProperties
      }
    >
      <span className="gframe__hook" aria-hidden="true" />
      <svg className="gframe__cord" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 0L0 100M50 0L100 100" />
        <path className="gframe__twist" d="M50 0L0 100M50 0L100 100" />
      </svg>
      <div className="gframe__body">
        <span className="gframe__side gframe__side--top" />
        <span className="gframe__side gframe__side--right" />
        <span className="gframe__side gframe__side--bottom" />
        <span className="gframe__side gframe__side--left" />
        <div className="gframe__face">
          <div className="gframe__lip">
            <figure className="gframe__mat">
              <div className="gframe__photo">
                <img src={photo.src} alt="" style={{ objectPosition: photo.focus }} />
              </div>
              <figcaption className="gframe__caption">{photo.tag}</figcaption>
            </figure>
          </div>
        </div>
      </div>
    </div>
  );
}

const STYLES: { id: Style; label: string }[] = [
  { id: "fade", label: "A · Fade away" },
  { id: "scatter", label: "B · Letters drift like petals" },
  { id: "whisper", label: "C · Spread and fade" },
];

function Page() {
  const [kind, setKind] = useState<Style>("scatter");
  const { ref, p } = usePinnedProgress();
  // the message is gone by 55% of the way; the first photo hangs in from 45% and is fully there by 85%
  const gone = span(p, 0.05, 0.55);
  const photo = span(p, 0.45, 0.85);
  return (
    <main className="min-h-svh bg-cover bg-fixed" style={{ backgroundImage: `url(${assets.revealBg})` }}>
      <nav className="fixed inset-x-2 top-2 z-50 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-white/85 p-1.5 shadow-md backdrop-blur">
        {STYLES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setKind(s.id)}
            className={`rounded-full px-3 py-1.5 font-display text-sm font-semibold ${kind === s.id ? "bg-maroon-deep text-ivory" : "text-maroon-deep"}`}
          >
            {s.label}
          </button>
        ))}
      </nav>

      <div className="flex h-[60svh] flex-col items-center justify-end pb-10 text-center">
        <p className="font-display text-lg text-maroon/70">…the wardrobe guide ends here. Scroll down ↓</p>
      </div>

      {/* pinned for two screens of scrolling: the message leaves, then the first photo arrives */}
      <section ref={ref} className="relative" style={{ height: "260svh" }}>
        <div className="sticky top-0 flex h-svh flex-col justify-center overflow-hidden pb-24 pt-16">
          <div className="px-5" style={{ opacity: photo }}>
            <SectionHeading eyebrow="Moments we treasure" title="Our Story" className="mb-0 sm:mb-4" />
          </div>
          <div className="relative flex justify-center pt-8 [--frame-w:min(72vw,300px,calc((100svh-430px)*0.72))]">
            <div aria-hidden="true" className="gallery-rail pointer-events-none absolute inset-x-0 top-8 z-[1] h-2.5 rounded-full" style={{ opacity: photo }} />
            <FirstFrame t={photo} />
          </div>
          <Message t={gone} kind={kind} />
        </div>
      </section>

      <div className="flex h-[60svh] items-start justify-center pt-10 text-center">
        <p className="font-display text-lg text-maroon/70">…and the rest of Our Story would slide in from here.</p>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
