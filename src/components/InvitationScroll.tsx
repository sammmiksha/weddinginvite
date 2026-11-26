import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Person, SideContent } from "../content";
import { ramp, useReducedMotion, useScrollProgress } from "../useScrollProgress";

/** Extra scroll distance (svh) the section is pinned for; the scroll is fully open well within it. */
const TRAVEL_SVH = 70;
/** Share of that distance over which it unrolls; the rest lets the guest read before the page moves on. */
const OPEN_TO = 0.6;
/** Never scale the open scroll below this to fit a short screen; past it, the open scroll pans up instead. */
const MIN_FIT = 0.84;

/**
 * Scroll geometry (px, before fitting), for phones and for wider screens:
 * - `wrap`: the paper wound on each rod when open (both rolls match); `rollClosed`: the bottom roll fully wound.
 * - `collar`: the gold rod showing past the paper's edges, `overhang` long; `cap`: the finial's length.
 * - `border`: inset and width of the gold border columns, matched by the border lines on the rolls.
 * - `top`/`bottom`: room kept clear of the music button and the bottom navigation.
 */
const WIDE = { wrap: 32, rollClosed: 52, collar: 20, overhang: 10, cap: 28, border: [8, 18], seal: 48, top: 56, bottom: 92 } as const;
const COMPACT = { wrap: 24, rollClosed: 40, collar: 15, overhang: 6, cap: 21, border: [6, 16], seal: 40, top: 76, bottom: 84 } as const;
type Dims = typeof WIDE | typeof COMPACT;

const noise = (freq: number, octaves: number, alpha: number, size: number) =>
  `url("data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${octaves}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.1 0 0 0 0 0.02 0 0 0 0 0.03 0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>`,
  )}")`;

/**
 * Wine-red silk: fine warp and weft, grain, a faint mottling (the cloth's own unevenness), and a warm pool of
 * light in the upper middle falling off to darker edges.
 */
const PAPER = [
  "repeating-linear-gradient(90deg,rgba(255,220,200,0.035) 0 1px,transparent 1px 4px)",
  "repeating-linear-gradient(0deg,rgba(0,0,0,0.035) 0 1px,transparent 1px 3px)",
  noise(0.9, 3, 0.22, 200),
  noise(0.008, 2, 0.16, 420),
  "radial-gradient(ellipse 80% 60% at 50% 36%,#7E1C22 0%,#610C10 50%,#3A0C13 100%)",
].join(",");

/** Gold side border: a fine line with a column of small four-petal florets and dots. */
const BORDER = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='26'>" +
    "<g fill='#D9BB7D'><path d='M8 6.5C9 8.6 9.6 9.2 11.5 10C9.6 10.8 9 11.4 8 13.5C7 11.4 6.4 10.8 4.5 10C6.4 9.2 7 8.6 8 6.5Z'/>" +
    "<circle cx='8' cy='20' r='1.1'/><circle cx='8' cy='1' r='0.8'/></g></svg>",
)}")`;

/** Polished antique gold round a horizontal axis, lit from above with a warm bounce underneath. */
const GOLD_CYL = "linear-gradient(180deg,#4A300B 0%,#8C6424 14%,#E9C978 30%,#FFF2C6 38%,#E4BC66 48%,#A67A2C 68%,#5C3F10 86%,#7A5A22 93%,#3A2607 100%)";

/** Cylinder lighting laid over a roll: dark top and bottom limbs, a narrow specular streak, a faint bounce. */
const CYL_SHADE = [
  "linear-gradient(180deg,transparent 31%,rgba(255,228,216,0.42) 37%,rgba(255,228,216,0.1) 41%,transparent 45%)",
  "linear-gradient(180deg,rgba(12,0,3,0.6) 0%,transparent 24%,transparent 70%,rgba(12,0,3,0.62) 100%)",
  "linear-gradient(180deg,transparent 82%,rgba(255,170,150,0.1) 91%,transparent 100%)",
];
/** Velvet nap; slides with the roll's turn, so the rolls are seen to rotate. */
const NAP = [
  "repeating-linear-gradient(180deg,rgba(255,225,215,0.045) 0 1px,transparent 1px 3px)",
  "repeating-linear-gradient(180deg,rgba(0,0,0,0.06) 0 1px,transparent 1px 7px)",
];
const ROLL_BASE = "linear-gradient(180deg,#2D080F 0%,#4E0A12 14%,#7A1A20 30%,#A3434B 40%,#8A2A31 50%,#610C10 66%,#3A0C13 84%,#2D080F 100%)";

/** Ornate finial, drawn pointing right from x=0 (the rod's end): flange, bead, onion dome and tip. */
const CAP_PATH =
  "M0 -36L2 -50L8 -50L10 -44L10 -24L14 -24C14 -36 24 -36 24 -24L28 -20C30 -40 52 -46 58 -26C61 -14 66 -8 72 -7L74 -7" +
  "C80 -9 84 -5 84 0C84 5 80 9 74 7L72 7C66 8 61 14 58 26C52 46 30 40 28 20L24 24C24 36 14 36 14 24L10 24L10 44L8 50L2 50L0 36Z";

function Cap({ size, side, overhang }: { size: number; side: "left" | "right"; overhang: number }) {
  const id = useId();
  const unit = size / 88;
  return (
    <svg
      viewBox="-2 -52 88 104"
      aria-hidden="true"
      className="absolute top-1/2"
      style={{
        width: size,
        height: (size * 104) / 88,
        [side === "left" ? "right" : "left"]: `calc(100% + ${overhang - 2 * unit}px)`,
        transform: `translateY(-50%)${side === "left" ? " scaleX(-1)" : ""}`,
      }}
    >
      <defs>
        <linearGradient id={`${id}g`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="-50" y2="50">
          <stop offset="0" stopColor="#4A300B" />
          <stop offset="0.14" stopColor="#8C6424" />
          <stop offset="0.3" stopColor="#E9C978" />
          <stop offset="0.38" stopColor="#FFF2C6" />
          <stop offset="0.48" stopColor="#E4BC66" />
          <stop offset="0.68" stopColor="#A67A2C" />
          <stop offset="0.86" stopColor="#5C3F10" />
          <stop offset="0.93" stopColor="#7A5A22" />
          <stop offset="1" stopColor="#3A2607" />
        </linearGradient>
        {/* falls off toward the tip and into the necks, so each swelling reads as round along the axis too */}
        <linearGradient id={`${id}x`} gradientUnits="userSpaceOnUse" x1="0" x2="84" y1="0" y2="0">
          <stop offset="0" stopColor="#2A1804" stopOpacity="0.35" />
          <stop offset="0.1" stopColor="#2A1804" stopOpacity="0" />
          <stop offset="0.3" stopColor="#2A1804" stopOpacity="0.25" />
          <stop offset="0.55" stopColor="#2A1804" stopOpacity="0" />
          <stop offset="0.84" stopColor="#2A1804" stopOpacity="0.3" />
          <stop offset="1" stopColor="#2A1804" stopOpacity="0.45" />
        </linearGradient>
        <radialGradient id={`${id}h`}>
          <stop offset="0" stopColor="#FFFBEA" stopOpacity="0.95" />
          <stop offset="1" stopColor="#FFFBEA" stopOpacity="0" />
        </radialGradient>
      </defs>
      <path d={CAP_PATH} fill={`url(#${id}g)`} />
      <path d={CAP_PATH} fill={`url(#${id}x)`} stroke="#4A300C" strokeOpacity="0.7" strokeWidth="1.2" strokeLinejoin="round" />
      {/* fillets between flange, bead and dome */}
      <path d="M10 -24V24M28 -20V20" stroke="#4A300C" strokeOpacity="0.55" strokeWidth="1.1" />
      <ellipse cx="44" cy="-24" rx="10" ry="4" fill={`url(#${id}h)`} />
      <ellipse cx="19" cy="-25" rx="3.5" ry="1.6" fill={`url(#${id}h)`} />
      <ellipse cx="5" cy="-40" rx="2.5" ry="5" fill={`url(#${id}h)`} opacity="0.6" />
    </svg>
  );
}

/**
 * One roll of the scroll: the paper wound on a rod (`wrap` across, carrying the border lines printed on the
 * paper), the gold rod showing past the paper's edges, and an ornate finial on each end. `turn` is how far
 * the surface has travelled (px); the nap and the knurled collars slide with it, so the roll turns.
 */
function Roller({ y, wrap, turn, d }: { y: number; wrap: number; turn: number; d: Dims }) {
  const [inset, width] = d.border;
  const gold = "rgba(217,187,125,0.6)";
  const lines = `linear-gradient(90deg,transparent ${inset}px,${gold} ${inset}px ${inset + 1}px,transparent ${inset + 1}px ${inset + width - 1}px,${gold} ${inset + width - 1}px ${inset + width}px,transparent ${inset + width}px calc(100% - ${inset + width}px),${gold} calc(100% - ${inset + width}px) calc(100% - ${inset + width - 1}px),transparent calc(100% - ${inset + width - 1}px) calc(100% - ${inset + 1}px),${gold} calc(100% - ${inset + 1}px) calc(100% - ${inset}px),transparent calc(100% - ${inset}px))`;
  const slide = `0 ${turn}px`;
  const collar = (side: "left" | "right"): CSSProperties => ({
    [side]: -d.overhang,
    width: d.overhang + 4,
    height: d.collar,
    backgroundImage: [
      "linear-gradient(90deg,rgba(60,38,8,0.85) 0 1px,transparent 1px calc(100% - 5px),rgba(60,38,8,0.5) calc(100% - 5px) calc(100% - 4px),transparent calc(100% - 4px))",
      "linear-gradient(180deg,rgba(30,18,2,0.35),transparent 30%,transparent 70%,rgba(30,18,2,0.4))",
      "repeating-linear-gradient(180deg,rgba(70,45,10,0.45) 0 1px,rgba(255,240,200,0.14) 1px 2px,transparent 2px 4px)",
      GOLD_CYL,
    ].join(","),
    backgroundPosition: `0 0,0 0,${slide},0 0`,
    transform: `translateY(-50%)${side === "right" ? " scaleX(-1)" : ""}`,
  });
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 z-20"
      style={{ top: y - wrap / 2, height: wrap, filter: "drop-shadow(0 7px 7px rgba(30,5,8,0.42)) drop-shadow(0 2px 2px rgba(30,5,8,0.3))" }}
    >
      <span className="absolute top-1/2" style={collar("left")} />
      <span className="absolute top-1/2" style={collar("right")} />
      <span
        className="absolute inset-0"
        style={{
          borderRadius: `${Math.round(wrap * 0.14)}px / 50%`,
          backgroundImage: [...CYL_SHADE, "linear-gradient(90deg,rgba(0,0,0,0.3),transparent 7%,transparent 93%,rgba(0,0,0,0.3))", ...NAP, lines, ROLL_BASE].join(","),
          backgroundPosition: `0 0,0 0,0 0,0 0,${slide},${slide},0 0,0 0`,
        }}
      />
      <Cap size={d.cap} side="left" overhang={d.overhang} />
      <Cap size={d.cap} side="right" overhang={d.overhang} />
    </div>
  );
}

/** Gold scrolls either side of a small blush lotus: the separator from the reference invitation. */
function LotusDivider({ className = "", style }: { className?: string; style?: CSSProperties }) {
  const id = useId();
  const scroll = (
    <g fill="none" stroke={`url(#${id}g)`} strokeWidth="1.5" strokeLinecap="round">
      <path d="M-14 0C-30 -10 -48 -10 -62 -2C-72 4 -84 3 -88 -4C-84 -11 -74 -10 -71 -4" />
      <path d="M-40 -6C-46 -16 -58 -18 -64 -12M-40 6C-46 15 -58 16 -63 10" />
      <path d="M-62 -2C-68 8 -82 12 -96 6" />
      <path d="M-100 0L-104 -3.4L-108 0L-104 3.4Z" fill={`url(#${id}g)`} stroke="none" />
      <circle cx="-48" cy="-12" r="1.6" fill={`url(#${id}g)`} stroke="none" />
      <circle cx="-48" cy="12" r="1.6" fill={`url(#${id}g)`} stroke="none" />
    </g>
  );
  return (
    <div data-reveal className={className} style={style}>
      <svg viewBox="-112 -22 224 36" className="mx-auto block h-7 w-48 drop-shadow-[0_1px_1px_rgba(20,4,6,0.5)] sm:h-8 sm:w-56" aria-hidden="true">
        <defs>
          <linearGradient id={`${id}g`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#F6DE9A" />
            <stop offset="0.5" stopColor="#D2A650" />
            <stop offset="1" stopColor="#9C7228" />
          </linearGradient>
          <linearGradient id={`${id}p`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#F7D3D3" />
            <stop offset="1" stopColor="#D98A98" />
          </linearGradient>
        </defs>
        {scroll}
        <g transform="scale(-1 1)">{scroll}</g>
        {/* lotus */}
        <g stroke="#B9874A" strokeWidth="0.6">
          <path d="M0 6C-10 4 -18 -2 -20 -8C-12 -8 -5 -4 0 2Z" fill={`url(#${id}p)`} />
          <path d="M0 6C10 4 18 -2 20 -8C12 -8 5 -4 0 2Z" fill={`url(#${id}p)`} />
          <path d="M0 6C-7 2 -10 -6 -8 -14C-3 -11 0 -5 0 2Z" fill={`url(#${id}p)`} />
          <path d="M0 6C7 2 10 -6 8 -14C3 -11 0 -5 0 2Z" fill={`url(#${id}p)`} />
          <path d="M0 4C-3 -2 -3 -10 0 -18C3 -10 3 -2 0 4Z" fill={`url(#${id}p)`} />
        </g>
        <path d="M-12 8H12" stroke={`url(#${id}g)`} strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function Parentage({ person, styles }: { person: Person; styles: (CSSProperties | undefined)[] }) {
  return person.parentage.map((p, i) => (
    <p key={p.relation} data-reveal style={styles[i]} className="font-display text-[0.95rem] italic leading-snug text-champagne-soft/90 sm:text-lg">
      ({p.relation} <span className="whitespace-nowrap">{p.first}</span> &{" "}
      <span className="whitespace-nowrap">{p.second})</span>
    </p>
  ));
}

interface Geometry {
  /** the open letter's height */
  paperH: number;
  /** the pinned stage's height */
  stageH: number;
  compact: boolean;
  /** each revealed line's top and height within the letter, in page order */
  marks: { top: number; h: number }[];
}

/**
 * The invitation as a royal wine-red scroll wound on two velvet rolls with gold rods and finials. A short
 * scroll unrolls it: the bottom roll travels down and thins as the paper unwinds, both rolls turn, and each
 * line of the letter rises into view as the paper uncovers it. Once open it holds still, but for a slow
 * sheen of light across the silk; scrolling back up rolls it closed. Driven by scroll position only.
 */
export function InvitationScroll({ side }: { side: SideContent }) {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const progress = useScrollProgress(sectionRef);
  const [geo, setGeo] = useState<Geometry>({ paperH: 0, stageH: 0, compact: false, marks: [] });

  useLayoutEffect(() => {
    const content = contentRef.current;
    const stage = stageRef.current;
    if (!content || !stage) return;
    const measure = () =>
      setGeo({
        paperH: content.offsetHeight,
        stageH: stage.clientHeight,
        compact: window.innerWidth < 640,
        marks: Array.from(content.querySelectorAll<HTMLElement>("[data-reveal]"), (el) => ({ top: el.offsetTop, h: el.offsetHeight })),
      });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [side]);

  const d: Dims = geo.compact ? COMPACT : WIDE;
  const { paperH, marks } = geo;
  const open = reduced ? 1 : ramp(progress, 0, OPEN_TO);
  /** centre-to-centre distance of the two rolls when wound up: touching, the bottom one a touch tucked under */
  const closedGap = d.wrap / 2 + d.rollClosed / 2 - 4;
  /** the paper's length between the two roll centres */
  const visible = closedGap + Math.max(0, paperH - closedGap) * open;
  const roll = d.rollClosed + (d.wrap - d.rollClosed) * open;
  const tie = reduced ? 0 : 1 - ramp(progress, 0, 0.08);
  const hint = 1 - ramp(progress, 0, 0.1);

  // fit the open scroll between the music button and the bottom navigation, scaling down only so far; past
  // that it unrolls from the top of the room and then pans up so its foot comes into view
  const room = geo.stageH - d.top - d.bottom;
  const fullH = paperH + d.wrap;
  const fit = paperH && !reduced ? Math.min(1, Math.max(MIN_FIT, room / fullH)) : 1;
  const nowH = (d.wrap / 2 + visible + roll / 2) * fit;
  const overflow = Math.max(0, fullH * fit - room);
  const top = d.top + Math.max(0, (room - nowH) / 2) - overflow * ramp(progress, OPEN_TO, 0.95);

  // each line fades and rises as the paper uncovers it (the bottom roll hides the paper below its centre line)
  const exposed = visible - roll / 2;
  let k = 0;
  const reveal = (): CSSProperties | undefined => {
    const m = marks[k++];
    if (reduced || !paperH) return undefined;
    if (!m) return { opacity: 0 };
    const t = Math.min(1, Math.max(0, (exposed - m.top - m.h * 0.2) / (m.h * 0.8 + 28)));
    const e = t * t * (3 - 2 * t);
    return { opacity: e, transform: `translateY(${(1 - e) * 10}px)` };
  };

  const scroll = (
    <div
      className="absolute left-1/2 w-[min(calc(100vw-96px),540px)] origin-top"
      style={
        reduced
          ? { position: "relative", left: "auto", margin: "0 auto", height: fullH }
          : { top, transform: `translateX(-50%) scale(${fit}) rotateX(${(1 - open) * 10}deg)`, transformStyle: "preserve-3d" }
      }
    >
      <p className="eyebrow absolute inset-x-0 -top-14 text-center text-maroon/70" style={{ opacity: hint }} aria-hidden={hint < 0.5}>
        Scroll to unveil the invitation
      </p>

      {/* shadows on the wall: the hanging paper's, and the bottom roll's, travelling down with it */}
      <div
        aria-hidden="true"
        className="absolute inset-x-1"
        style={{
          top: d.wrap / 2,
          height: visible,
          boxShadow: "0 22px 34px -10px rgba(45,8,14,0.45), 0 6px 14px rgba(45,8,14,0.22), 14px 16px 30px -14px rgba(45,8,14,0.25)",
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-x-6 rounded-[50%] bg-[radial-gradient(ellipse,rgba(50,10,15,0.38),transparent_70%)] blur-md"
        style={{ top: d.wrap / 2 + visible + roll / 2, height: 30 }}
      />

      {/* the paper: its height is the unrolled length; the full letter is clipped to it */}
      <div className="absolute inset-x-0 z-10 overflow-hidden" style={{ top: d.wrap / 2, height: visible }}>
        <div
          ref={contentRef}
          className="relative flex flex-col items-center gap-1 px-8 pb-12 pt-11 text-center short:gap-0.5 short:pb-8 short:pt-8 sm:px-16 sm:pb-14 sm:pt-12"
          style={{
            backgroundColor: "#610C10",
            backgroundImage: PAPER,
            boxShadow:
              "inset 16px 0 24px -16px rgba(0,0,0,0.65), inset -16px 0 24px -16px rgba(0,0,0,0.65), inset 1px 0 0 rgba(255,200,180,0.12), inset -1px 0 0 rgba(255,200,180,0.12)",
          }}
        >
          {/* gold borders down both sides: an outer line, a column of florets, an inner hairline */}
          {(["left", "right"] as const).map((edge) => (
            <div key={edge} aria-hidden="true" className="pointer-events-none absolute inset-y-0" style={{ [edge]: d.border[0], width: d.border[1] }}>
              <div className="absolute inset-y-0 left-0 w-px bg-champagne/80" />
              <div className="absolute inset-y-0 right-0 w-px bg-champagne/45" />
              <div className="absolute inset-y-0 left-px right-px" style={{ backgroundImage: BORDER, backgroundRepeat: "repeat-y", backgroundPosition: "center top" }} />
            </div>
          ))}

          <LotusDivider className="mb-3 short:mb-1.5" style={reveal()} />
          <p data-reveal style={reveal()} className="font-display text-[1.05rem] leading-relaxed text-ivory short:leading-snug sm:text-xl">
            {side.blessing}
          </p>
          <p data-reveal style={reveal()} className="mt-1 font-display text-[0.98rem] leading-relaxed text-champagne-soft short:leading-snug sm:text-lg">
            {side.invite}
          </p>

          <p data-reveal style={reveal()} className="text-name-gilt mt-3 font-swash text-[3.4rem] leading-[1.2] short:mt-1.5 short:leading-[1.1] sm:text-[4.2rem]">
            {side.first.name}
          </p>
          <Parentage person={side.first} styles={side.first.parentage.map(reveal)} />

          <p data-reveal style={reveal()} className="my-1.5 font-display text-xl italic text-ivory short:my-0.5 sm:text-2xl">
            with
          </p>

          <p data-reveal style={reveal()} className="text-name-gilt font-swash text-[3.4rem] leading-[1.2] short:leading-[1.1] sm:text-[4.2rem]">
            {side.second.name}
          </p>
          <Parentage person={side.second} styles={side.second.parentage.map(reveal)} />

          <LotusDivider className="mt-4 short:mt-2" style={reveal()} />
        </div>

        {/* once open, a slow sheen of light drifts across the silk */}
        {open >= 1 && !reduced && <div aria-hidden="true" className="scroll-sheen" />}

        {/* the paper turning out from under the top roll, and curving round into the roll below */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-7 bg-gradient-to-b from-black/50 to-transparent" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-12"
          style={{ background: "linear-gradient(180deg,transparent,rgba(255,190,170,0.06) 35%,rgba(10,0,3,0.25) 60%,rgba(10,0,3,0.6))" }}
        />
      </div>

      <Roller y={d.wrap / 2} wrap={d.wrap} turn={visible} d={d} />
      <Roller y={d.wrap / 2 + visible} wrap={roll} turn={visible} d={d} />

      {/* gold silk tie with a wax seal, holding the wound scroll; it slips away as the scroll opens */}
      {tie > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 z-30"
          style={{ top: -6, opacity: tie, transform: `translateX(-50%) translateY(${(1 - tie) * 24}px) scale(${0.92 + tie * 0.08})` }}
        >
          <span
            className="block w-6 rounded-[3px] shadow-[0_2px_4px_rgba(30,5,8,0.4)]"
            style={{ height: d.wrap + d.rollClosed - 4 + 12, background: "linear-gradient(90deg,#7A5420,#C99A45 18%,#F3D990 45%,#C99A45 72%,#6A4818)" }}
          />
          <span
            className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-display text-lg font-semibold text-[#F3D990]"
            style={{
              width: d.seal,
              height: d.seal,
              background: "radial-gradient(circle at 35% 30%,#B5384A,#7A1A28 55%,#4A0C14)",
              boxShadow: "0 3px 8px rgba(30,5,8,0.5), inset 0 0 0 3px rgba(40,5,10,0.35), inset 0 2px 3px rgba(255,190,190,0.25)",
            }}
          >
            K
          </span>
        </div>
      )}
    </div>
  );

  return (
    <section
      ref={sectionRef}
      aria-label="Wedding invitation"
      className="relative w-full"
      style={{ height: reduced ? "auto" : `calc(100svh + ${TRAVEL_SVH}svh)` }}
    >
      {/* the stage clips only top and bottom, so the finials may reach into the section's side padding */}
      <div
        ref={stageRef}
        className={reduced ? "py-10" : "sticky top-0 h-svh [overflow-x:visible] [overflow-y:clip]"}
        style={reduced ? undefined : { perspective: 1400 }}
      >
        {scroll}
      </div>
    </section>
  );
}
