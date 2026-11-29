import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { wardrobe } from "../content";
import { dwell, pinnedProgress } from "../useScrollProgress";

const n = wardrobe.length;
const pad = (k: number) => String(k).padStart(2, "0");
const clampCard = (k: number) => Math.max(0, Math.min(n - 1, k));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Tablets and up lay the stage out wide, with the guidance beside the posters; phones stack it. */
const WIDE_QUERY = "(min-width: 768px)";
const subscribeWide = (onChange: () => void) => {
  const mq = window.matchMedia(WIDE_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
};
const useWide = () => useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches);

/** Catch-up time constant (ms) that smooths mouse-wheel steps; it settles exactly on the scroll position. */
const SCRUB_MS = 90;
/** Page scroll per look, in svh. */
const SCROLL_SVH = 70;

/** The function days, for the pills: each jumps to that day's first look. */
const days = [...new Set(wardrobe.map((l) => l.date))].map((date, k) => ({
  date,
  label: `Day ${k + 1}`,
  first: wardrobe.findIndex((l) => l.date === date),
  count: wardrobe.filter((l) => l.date === date).length,
}));
const dayOf = (i: number) => days.findIndex((d) => d.date === wardrobe[i].date);

/**
 * Each look floods the stage with its own colour, taken from its poster: `base` is the ground, `glow` the
 * spotlight behind the poster. All are deep enough for the ivory lettering.
 */
type Rgb = [number, number, number];
const STAGES: Record<string, { base: Rgb; glow: Rgb }> = {
  // antique champagne gold
  birad: { base: [146, 108, 58], glow: [222, 190, 132] },
  // saffron and marigold
  bhajan: { base: [180, 86, 26], glow: [244, 152, 66] },
  // dusty rose
  maayra: { base: [168, 70, 98], glow: [238, 152, 170] },
  // burgundy
  sangeet: { base: [82, 18, 36], glow: [164, 50, 78] },
  // royal teal
  carnival: { base: [20, 80, 86], glow: [66, 146, 146] },
  // the wedding's maroon, lit gold
  wedding: { base: [90, 24, 20], glow: [190, 124, 58] },
};
const stages = wardrobe.map((look) => STAGES[look.key] ?? STAGES.wedding);

const toLinear = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toSrgb = (c: number) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklab([r, g, b]: Rgb) {
  const [R, G, B] = [toLinear(r), toLinear(g), toLinear(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
/** Hues (degrees) the blend avoids passing through: greens and olives, which no look's palette contains. */
const AVOID_HUE: [number, number] = [95, 165];
const passesThrough = (from: number, delta: number, [lo, hi]: [number, number]) => {
  for (let k = 1; k < 12; k++) {
    const h = (((from + (delta * k) / 12) % 360) + 360) % 360;
    if (h > lo && h < hi) return true;
  }
  return false;
};
/**
 * Blends in OKLCH: lightness and chroma move evenly and the hue turns round the colour wheel, so neighbouring
 * looks pass through rich intermediate colours (maroon → plum → teal) instead of greying out as a straight
 * blend does between opposite hues. The shorter turn is taken unless it crosses greens.
 */
function mixColor(a: Rgb, b: Rgb, t: number) {
  const [La, Aa, Ba] = toOklab(a);
  const [Lb, Ab, Bb] = toOklab(b);
  const Ca = Math.hypot(Aa, Ba);
  const Cb = Math.hypot(Ab, Bb);
  const ha = (Math.atan2(Ba, Aa) * 180) / Math.PI;
  const hb = (Math.atan2(Bb, Ab) * 180) / Math.PI;
  let delta = ((((hb - ha) % 360) + 540) % 360) - 180;
  if (Ca > 0.02 && Cb > 0.02 && passesThrough(ha, delta, AVOID_HUE) && !passesThrough(ha, delta - Math.sign(delta) * 360, AVOID_HUE)) {
    delta -= Math.sign(delta) * 360;
  }
  const h = (ha + delta * t) * (Math.PI / 180);
  const L = La + (Lb - La) * t;
  const C = Ca + (Cb - Ca) * t;
  const [M, S] = [C * Math.cos(h), C * Math.sin(h)];
  const l = (L + 0.3963377774 * M + 0.2158037573 * S) ** 3;
  const m = (L - 0.1055613458 * M - 0.0638541728 * S) ** 3;
  const s = (L - 0.0894841775 * M - 1.291485548 * S) ** 3;
  const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const [r, g, bl] = rgb.map((c) => Math.round(Math.max(0, Math.min(255, toSrgb(c)))));
  return `rgb(${r} ${g} ${bl})`;
}
/** Eased half-way towards a smoothstep, so each look's colour holds a little around its poster. */
const holdEase = (t: number) => t + (t * t * (3 - 2 * t) - t) * 0.5;

/**
 * The queue: a poster's scale by its place relative to the one in front (0). The next looks wait to the right,
 * each smaller than the last; the one just seen shrinks away to the left.
 */
const SCALE: Record<number, number> = { [-2]: 0.48, [-1]: 0.62, 0: 1, 1: 0.62, 2: 0.47, 3: 0.39, 4: 0.33, 5: 0.29 };
const SLOT_MIN = -2;
const SLOT_MAX = 5;

/**
 * The guests' entrance: the first time a poster stands in front (once per visit), its women walk in from the left
 * and its men from the right onto the poster's empty stage, drift a touch past their places and settle; then the
 * original poster fades in over them, so at rest the card is the poster itself. Each group moves as one: the guests
 * in a group overlap, and one moving alone would show the hole where the guest in front of them was cut out.
 */
const ENTER_EASE = "cubic-bezier(0.33, 1, 0.68, 1)";
const SETTLE_EASE = "cubic-bezier(0.45, 0, 0.55, 1)";
/** The men set off this long after the women (ms). */
const MEN_DELAY = 280;
/** How far past their places the guests drift before settling back, in % of the poster's width. */
const SETTLE = 1.2;

/** A group's walk in from `side` (-1 left, 1 right): from beyond the poster's edge, a touch past its place, home. */
function walkIn(el: HTMLElement, side: -1 | 1, delay: number, duration: number) {
  const move = el.animate(
    [
      { transform: `translate3d(${side * 100}%,0,0)`, easing: ENTER_EASE },
      { transform: `translate3d(${-side * SETTLE}%,0,0)`, offset: 0.8, easing: SETTLE_EASE },
      { transform: "translate3d(0,0,0)" },
    ],
    { duration, delay, fill: "both" },
  );
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration * 0.35, delay, easing: "ease-out", fill: "both" });
  return move.finished;
}

async function enter(card: HTMLElement, duration: number) {
  const part = (name: string) => card.querySelector<HTMLImageElement>(`[data-part="${name}"]`)!;
  const poster = part("poster");
  const rest = () => {
    poster.style.opacity = "1";
  };
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return rest();
  const imgs = [...card.querySelectorAll("img")];
  try {
    // on a slow connection the walk waits for its layers, so it never starts with a guest missing
    imgs.forEach((img) => (img.loading = "eager"));
    await Promise.all(imgs.map((img) => img.decode()));
  } catch {
    return rest();
  }
  await Promise.all([walkIn(part("women"), -1, 0, duration), walkIn(part("men"), 1, MEN_DELAY, duration)]);
  poster.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease", fill: "forwards" });
}

/**
 * The wardrobe as a showroom stage: the look in front stands large in the centre with the next ones queued
 * smaller to its right, its name written huge and faint behind it, and the whole stage takes the look's colour.
 * It only ever moves when the guest scrolls, but for each poster's guests walking in, once, see enter().
 *
 * The section pins while the page scrolls past it, the scroll position driving the queue sideways (smoothed a
 * little for wheel steps); once the last look is in front the pin releases. On phones each look rests in front
 * for a stretch of the scroll before the next slides in, so stopping anywhere lands on a whole look.
 *
 * The day pills and arrows scroll to a look; Discover (or tapping the poster in front) opens it in full with the
 * women's and men's guidance.
 */
export function Wardrobe() {
  const wide = useWide();
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const ghostRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const barRef = useRef<HTMLDivElement>(null);
  const geo = useRef({ w: 0, h: 0, cw: 0, ch: 0, cy: 0 });
  const posRef = useRef(0);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);

  /** Lays everything out for a position in looks (0 = first look in front, n - 1 = last). */
  const paint = useCallback((pos: number) => {
    posRef.current = pos;
    const { w, cw, ch, cy } = geo.current;
    if (!w) return;
    // the queue's anchor x for each whole slot, from the front poster's centre
    const gap = cw * 0.2;
    const X: Record<number, number> = { 0: 0 };
    for (let k = 1; k <= SLOT_MAX; k++) X[k] = X[k - 1] + (cw * (SCALE[k - 1] + SCALE[k])) / 2 + gap * SCALE[k];
    for (let k = -1; k >= SLOT_MIN; k--) X[k] = X[k + 1] - (cw * (SCALE[k + 1] + SCALE[k])) / 2 - gap * SCALE[k];

    cardRefs.current.forEach((el, i) => {
      if (!el) return;
      const o = Math.max(SLOT_MIN, Math.min(SLOT_MAX, i - pos));
      const lo = Math.min(SLOT_MAX - 1, Math.floor(o));
      const t = o - lo;
      const x = lerp(X[lo], X[lo + 1], t);
      const s = lerp(SCALE[lo], SCALE[lo + 1], t);
      const raw = i - pos;
      // the one just seen fades as it leaves; the queue fades out at its far end
      const fade = raw < -1 ? Math.max(0, 1 - (-1 - raw) / 0.7) : raw > 3.4 ? Math.max(0, 1 - (raw - 3.4)) : 1;
      const d = Math.min(1, Math.abs(raw));
      el.style.transform = `translate3d(${(w / 2 + x - cw / 2).toFixed(1)}px,${(cy - ch / 2).toFixed(1)}px,0) scale(${s.toFixed(4)})`;
      el.style.opacity = fade.toFixed(3);
      el.style.visibility = fade < 0.01 ? "hidden" : "visible";
      el.style.filter = `brightness(${(1 - d * 0.12).toFixed(3)}) saturate(${(1 - d * 0.1).toFixed(3)})`;
      el.style.zIndex = String(20 - Math.round(Math.abs(raw) * 3));
    });

    // the name behind: each look's word drifts and fades as its poster leaves the front
    ghostRefs.current.forEach((el, i) => {
      if (!el) return;
      const o = i - pos;
      el.style.opacity = Math.max(0, 1 - Math.abs(o) * 1.7).toFixed(3);
      el.style.transform = `translate3d(${(o * w * 0.12).toFixed(1)}px,0,0)`;
    });

    if (barRef.current) barRef.current.style.transform = `scaleX(${n > 1 ? Math.max(0, Math.min(1, pos / (n - 1))) : 1})`;

    const stage = stageRef.current;
    if (stage) {
      const p = Math.max(0, Math.min(n - 1, pos));
      const i = Math.max(0, Math.min(n - 2, Math.floor(p)));
      const a = stages[i];
      const b = stages[Math.min(n - 1, i + 1)];
      const te = holdEase(n > 1 ? p - i : 0);
      stage.style.setProperty("--ward-base", mixColor(a.base, b.base, te));
      stage.style.setProperty("--ward-glow", mixColor(a.glow, b.glow, te));
    }
    setActive(clampCard(Math.round(pos)));
  }, []);

  // the stage's size sets the posters' size and the ghost words' size
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => {
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      const cy = h * (wide ? 0.41 : 0.4);
      // wide: the poster's foot stays above the lettering block, which takes the stage's bottom ~230px
      const ch = wide ? Math.min(h * 0.58, 560, 2 * (h - 230 - cy)) : Math.min(h * 0.5, w * 0.56 * (16 / 9));
      const cw = (ch * 9) / 16;
      geo.current = { w, h, cw, ch, cy };
      stage.style.setProperty("--cw", `${cw}px`);
      stage.style.setProperty("--ch", `${ch}px`);
      stage.style.setProperty("--ghost-y", `${cy - ch * 0.24}px`);
      stage.style.setProperty("--band-top", `${cy - ch / 2}px`);
      wardrobe.forEach((look, i) => {
        const el = ghostRefs.current[i];
        // as large as the stage allows, but the whole word always fits across it
        if (el) el.style.fontSize = `${Math.min(h * 0.25, (w * 0.92) / (look.key.length * 0.86))}px`;
      });
      paint(posRef.current);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [wide, paint]);

  // the page's own scroll position drives the stage; phones rest on each look before easing to the next
  useEffect(() => {
    let raf = 0;
    let last = 0;
    let shown = -1;
    const target = () => {
      const el = sectionRef.current;
      const u = el ? pinnedProgress(el.getBoundingClientRect(), window.innerHeight) * (n - 1) : 0;
      return wide ? u : dwell(u);
    };
    const tick = (now: number) => {
      const t = target();
      const dt = last ? Math.min(64, now - last) : 16;
      last = now;
      shown = shown < 0 ? t : shown + (t - shown) * (1 - Math.exp(-dt / SCRUB_MS));
      if (Math.abs(t - shown) < 0.002) shown = t;
      paint(shown);
      // the loop only runs while catching up with the scroll; at rest nothing moves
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
  }, [wide, paint]);

  // the guests' entrance: once the stage is on screen, each poster's the first time it stands in front
  const [onScreen, setOnScreen] = useState(false);
  const entered = useRef(new Set<number>());
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        setOnScreen(true);
      },
      { threshold: 0.45 },
    );
    io.observe(stage);
    return () => io.disconnect();
  }, [wide]);
  useEffect(() => {
    const card = cardRefs.current[active];
    if (!onScreen || !card || entered.current.has(active)) return;
    entered.current.add(active);
    enter(card, wide ? 1700 : 1350);
  }, [onScreen, active, wide]);

  /** Scrolls the page (the stage never animates on its own) to where look `k` stands in front. */
  const go = (k: number) => {
    const el = sectionRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({ top: top + (clampCard(k) / Math.max(1, n - 1)) * (el.offsetHeight - window.innerHeight), behavior: "smooth" });
  };
  const pick = (i: number) => (i === active ? setOpen(true) : go(i));

  const look = wardrobe[active];
  const day = dayOf(active);
  const roundBtn =
    "grid size-11 shrink-0 place-items-center rounded-full border border-[#fbf3e4]/55 text-[#fbf3e4] transition hover:bg-[#fbf3e4]/15 disabled:pointer-events-none disabled:opacity-30";

  const stage = (
    <div
      ref={stageRef}
      className={`ward-stage relative isolate overflow-hidden rounded-[22px] text-[#fbf3e4] ${
        wide ? "h-full w-full" : "mx-auto min-h-0 w-[calc(100%-9vw)] flex-1"
      }`}
    >
      {/* the look's name, huge and faint behind the posters */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-[var(--ghost-y)] -z-0 -translate-y-1/2">
        {wardrobe.map((l, i) => (
          <span
            key={l.key}
            ref={(el) => {
              ghostRefs.current[i] = el;
            }}
            className="ward-ghost absolute inset-x-0 top-0 -translate-y-1/2 text-center"
          >
            {l.key}
          </span>
        ))}
      </div>

      {/* posters: absolutely placed, laid out by paint() */}
      {wardrobe.map((card, i) => (
        <button
          key={card.key}
          ref={(el) => {
            cardRefs.current[i] = el;
          }}
          type="button"
          onClick={() => pick(i)}
          aria-label={i === active ? `Discover ${card.name}: ${card.attire}` : `Show ${card.name}`}
          aria-current={i === active ? "true" : undefined}
          className="ward-card absolute left-0 top-0 h-[var(--ch)] w-[var(--cw)] origin-center will-change-transform"
        >
          {/* the empty stage and the guests, who walk in once (enter()); then the poster itself, over them */}
          <img data-part="stage" src={card.layers.stage} alt="" aria-hidden="true" loading={i < 2 ? "eager" : "lazy"} draggable={false} width={900} height={1600} className="absolute inset-0" />
          <img data-part="men" src={card.layers.men} alt="" aria-hidden="true" loading={i < 2 ? "eager" : "lazy"} draggable={false} width={900} height={1600} className="absolute inset-0 opacity-0" />
          <img data-part="women" src={card.layers.women} alt="" aria-hidden="true" loading={i < 2 ? "eager" : "lazy"} draggable={false} width={900} height={1600} className="absolute inset-0 opacity-0" />
          <img
            data-part="poster"
            src={card.poster}
            alt={`${card.name} wardrobe guide: ${card.attire}`}
            loading={i < 2 ? "eager" : "lazy"}
            draggable={false}
            width={900}
            height={1600}
            className="absolute inset-0 opacity-0 motion-reduce:opacity-100"
          />
        </button>
      ))}

      {/* top: the days and the counter */}
      <div className="absolute inset-x-5 top-5 z-40 flex items-center justify-between gap-3 sm:inset-x-9 sm:top-6">
        <div className="flex gap-2">
          {days.map((d, k) => (
            <button
              key={d.date}
              type="button"
              onClick={() => go(d.first)}
              aria-pressed={k === day}
              className={`ward-pill ${k === day ? "ward-pill--on" : ""}`}
            >
              {d.label}
              <span className="ward-pill__count">{pad(d.count)}</span>
            </button>
          ))}
        </div>
        {wide && <p className="ward-title-pill">Wardrobe Guide</p>}
        {wide && (
          <p className="ward-caps tabular-nums text-[#fbf3e4]/80" aria-live="polite">
            {pad(active + 1)} / {pad(n)}
          </p>
        )}
      </div>

      {/* bottom left: what this look is */}
      <div key={look.key} className={`absolute z-40 ${wide ? "bottom-[84px] left-9 max-w-[52%]" : "inset-x-5 bottom-[84px]"}`}>
        <p className="ward-caps animate-rise tabular-nums text-[#fbf3e4]/75">
          {wide ? `Wardrobe Guide · ${days[day].label}` : `${pad(active + 1)} / ${pad(n)}`} · {look.date.replace(",", "")}
        </p>
        <h3 className="ward-name animate-rise [animation-delay:0.05s]">{look.name}</h3>
        <p className="ward-edition animate-rise [animation-delay:0.1s]">{look.attire}</p>
      </div>

      {/* bottom right (a row along the bottom on phones): the guidance, the arrows and Discover */}
      <div className={`absolute z-40 flex items-end ${wide ? "bottom-[84px] right-9 flex-col gap-4" : "inset-x-5 bottom-5"}`}>
        {wide && (
          <dl key={look.key} className="ward-guide animate-rise">
            <div>
              <dt>Women</dt>
              <dd>{look.women}</dd>
            </div>
            <div>
              <dt>Men</dt>
              <dd>{look.men}</dd>
            </div>
          </dl>
        )}
        <div className={`flex items-center gap-3 ${wide ? "" : "w-full"}`}>
          <button type="button" onClick={() => go(active - 1)} disabled={active === 0} aria-label="Previous look" className={roundBtn}>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="m15 6-6 6 6 6" />
            </svg>
          </button>
          <button type="button" onClick={() => go(active + 1)} disabled={active === n - 1} aria-label="Next look" className={roundBtn}>
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
          <button type="button" onClick={() => setOpen(true)} className={`ward-discover ${wide ? "" : "ml-auto"}`}>
            Discover
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>

      {/* progress hairline along the stage's foot */}
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 z-40 h-[2px] bg-[#fbf3e4]/12">
        <div ref={barRef} className="h-full origin-left bg-[#e9cf98]" style={{ transform: "scaleX(0)" }} />
      </div>
    </div>
  );

  return (
    <>
      {/* a screen tall plus the scroll the looks take: the stage holds while the page scrolls past */}
      <section ref={sectionRef} aria-label="Wardrobe guide" className="relative z-10" style={{ height: `calc(100svh + ${(n - 1) * SCROLL_SVH}svh)` }}>
        {wide ? (
          // the stage fills the page up to its gold border (4.2% of the width, 2.4% of the height); the
          // navigation floats over its foot, so the lettering and controls sit above it
          <div className="sticky top-0 h-svh px-[calc(4.2vw+2px)] py-[calc(2.4svh+2px)]">{stage}</div>
        ) : (
          // phones: the title, then the stage down to just above the bottom navigation
          <div className="sticky top-0 flex h-svh flex-col pb-[84px] pt-3">
            <h2 className="mb-2 text-center font-swash text-[2.4rem] leading-tight text-maroon">Wardrobe Guide</h2>
            {stage}
          </div>
        )}
      </section>
      {open && createPortal(<Discover index={active} onClose={() => setOpen(false)} />, document.body)}
    </>
  );
}

/** A look in full: its poster beside the date, dress code and the women's and men's guidance. */
function Discover({ index, onClose }: { index: number; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const look = wardrobe[index];
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close.current();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
      opener?.focus();
    };
  }, []);

  const s = stages[index];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${look.name} wardrobe guide`}
      className="fixed inset-0 z-[80] overflow-y-auto px-4 py-6 backdrop-blur-md [animation:fade-in_0.4s_ease_both]"
      style={{ background: `rgb(${s.base.join(" ")} / 0.9)` } as CSSProperties}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <button
        ref={closeRef}
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="fixed right-4 top-4 z-10 grid size-11 place-items-center rounded-full border border-[#fbf3e4]/55 bg-black/15 text-[#fbf3e4] transition hover:bg-[#fbf3e4]/15"
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="m6 6 12 12M18 6 6 18" />
        </svg>
      </button>
      <div className="mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center gap-8 text-[#fbf3e4] md:flex-row md:gap-14" onClick={(e) => e.target === e.currentTarget && onClose()}>
        <img
          src={look.poster}
          alt={`${look.name} wardrobe guide: ${look.attire}`}
          className="max-h-[min(78svh,720px)] w-auto max-w-[86vw] rounded-[18px] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.7)] [animation:fade-in_0.5s_ease_both]"
        />
        <div className="max-w-sm text-center md:text-left">
          <p className="ward-caps text-[#fbf3e4]/75">
            {days[dayOf(index)].label} · {look.date.replace(",", "")}
          </p>
          <h3 className="ward-name">{look.name}</h3>
          {look.subtitle && <p className="ward-caps mt-1 text-[#fbf3e4]/70">{look.subtitle}</p>}
          <p className="ward-edition">{look.attire}</p>
          <dl className="ward-guide ward-guide--sheet mt-6">
            <div>
              <dt>Women</dt>
              <dd>{look.women}</dd>
            </div>
            <div>
              <dt>Men</dt>
              <dd>{look.men}</dd>
            </div>
          </dl>
        </div>
      </div>
    </div>
  );
}
