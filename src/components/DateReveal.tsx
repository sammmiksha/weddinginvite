import { useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type MouseEvent, type ReactNode, type Ref } from "react";
import { assets, dateReveal } from "../content";
import type { Guard } from "../floral/engine";
import { useReducedMotion } from "../useScrollProgress";
import { FloralShower, type FloralShowerHandle } from "./FloralShower";

type Pt = [number, number];

/** Point and tangent angle (degrees) on a cubic Bézier at t. */
function cubicAt([p0, p1, p2, p3]: Pt[], t: number): { x: number; y: number; deg: number } {
  const u = 1 - t;
  const x = u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0];
  const y = u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1];
  const dx = 3 * u * u * (p1[0] - p0[0]) + 6 * u * t * (p2[0] - p1[0]) + 3 * t * t * (p3[0] - p2[0]);
  const dy = 3 * u * u * (p1[1] - p0[1]) + 6 * u * t * (p2[1] - p1[1]) + 3 * t * t * (p3[1] - p2[1]);
  return { x, y, deg: (Math.atan2(dy, dx) * 180) / Math.PI };
}

const cubicD = ([a, b, c, d]: Pt[]) => `M${a[0]} ${a[1]}C${b[0]} ${b[1]} ${c[0]} ${c[1]} ${d[0]} ${d[1]}`;

/** A petal pointing up from its base at the origin. */
const petalD = (l: number, w: number) => `M0 0C${-w} ${-l * 0.35} ${-w * 0.7} ${-l * 0.82} 0 ${-l}C${w * 0.7} ${-l * 0.82} ${w} ${-l * 0.35} 0 0Z`;

/** Frilled circle for marigold rings. */
function frill(r: number, n: number, depth: number, turn = 0) {
  let d = "";
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2 + turn;
    const am = ((i + 0.5) / n) * Math.PI * 2 + turn;
    const a1 = ((i + 1) / n) * Math.PI * 2 + turn;
    const [x0, y0] = [Math.cos(a0) * (r - depth), Math.sin(a0) * (r - depth)];
    const [xm, ym] = [Math.cos(am) * r * 1.1, Math.sin(am) * r * 1.1];
    const [x1, y1] = [Math.cos(a1) * (r - depth), Math.sin(a1) * (r - depth)];
    d += `${i === 0 ? `M${x0.toFixed(2)} ${y0.toFixed(2)}` : ""}Q${xm.toFixed(2)} ${ym.toFixed(2)} ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  }
  return `${d}Z`;
}

function Marigold({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="url(#dr-gold)" strokeWidth="0.45">
      <path d={frill(r, 14, r * 0.18)} fill="#D9600F" />
      <path d={frill(r * 0.76, 11, r * 0.16, 0.25)} fill="#F28C1B" />
      <path d={frill(r * 0.52, 9, r * 0.14, 0.5)} fill="#FFB02E" />
      <circle r={r * 0.2} fill="#9C4A0C" stroke="none" />
    </g>
  );
}

/** A bud's petals, outermost first: angle when open, length, width, fill. Closed, they fold into one bud. */
const BUD_PETALS: { a: number; l: number; w: number; fill: string }[] = [
  { a: -62, l: 20, w: 7, fill: "url(#dr-bud-dark)" },
  { a: 62, l: 20, w: 7, fill: "url(#dr-bud-dark)" },
  { a: -30, l: 24, w: 7.5, fill: "url(#dr-bud)" },
  { a: 30, l: 24, w: 7.5, fill: "url(#dr-bud)" },
  { a: 0, l: 26, w: 8, fill: "url(#dr-bud)" },
];

/** A lotus bud on its stem; `open` blooms it into a small lotus with a gold heart, `delay` seconds after the call. */
function LotusBud({ x, y, deg, open, delay }: { x: number; y: number; deg: number; open: boolean; delay: number }) {
  const motion = (transform: string, origin = "50% 100%"): CSSProperties => ({
    transformBox: "fill-box",
    transformOrigin: origin,
    transform,
    transition: `transform 1.3s cubic-bezier(0.22,1.25,0.36,1) ${delay}s`,
  });
  return (
    <g transform={`translate(${x} ${y}) rotate(${deg + 90})`}>
      <path d="M0 2C-5 1 -6 -3 -4 -6M0 2C5 1 6 -3 4 -6" fill="none" stroke="#4E7A3A" strokeWidth="1.4" strokeLinecap="round" />
      {BUD_PETALS.map((p) => (
        <g key={p.a} style={motion(open ? `rotate(${p.a}deg)` : `rotate(${Math.sign(p.a) * 3}deg) scale(0.96)`)}>
          <path d={petalD(p.l, p.w)} fill={p.fill} stroke="url(#dr-gold)" strokeWidth="0.7" />
          <path d={`M0 -2V${-p.l * 0.78}`} stroke="#B5385A" strokeWidth="0.6" opacity="0.5" />
        </g>
      ))}
      <circle cy="-3" r="3.4" fill="url(#dr-gold)" stroke="#8C6424" strokeWidth="0.4" style={motion(open ? "scale(1)" : "scale(0)", "center")} />
    </g>
  );
}

function Leaf({ x, y, deg, flip }: { x: number; y: number; deg: number; flip: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${deg + (flip ? 50 : -50)})`}>
      <path d="M0 0C4 -5.5 13 -7 20 0C13 7 4 5.5 0 0Z" fill="url(#dr-leaf)" stroke="url(#dr-gold)" strokeWidth="0.5" />
      <path d="M1.5 0H17" stroke="#2E5626" strokeWidth="0.55" opacity="0.7" />
    </g>
  );
}

/** Stems fanning out from the lotus to one side (the other side is mirrored); each ends in a bud or a marigold. */
const STEMS: { c: Pt[]; end: "bud" | "marigold" }[] = [
  { c: [[-6, -8], [-6, -46], [-16, -78], [-26, -100]], end: "bud" },
  { c: [[-8, -4], [-24, -38], [-44, -66], [-66, -82]], end: "marigold" },
  { c: [[-10, 0], [-42, -10], [-70, -24], [-96, -46]], end: "bud" },
  { c: [[-10, 2], [-52, 10], [-100, 2], [-128, -20]], end: "marigold" },
  { c: [[-10, 4], [-62, 22], [-120, 24], [-152, 4]], end: "bud" },
];

function StemSide({ open }: { open: boolean }) {
  return (
    <g>
      {STEMS.map(({ c }, i) => (
        <g key={i} fill="none" strokeLinecap="round">
          <path d={cubicD(c)} stroke="#C99A45" strokeWidth="2.8" opacity="0.65" />
          <path d={cubicD(c)} stroke="#4E7A3A" strokeWidth="1.6" />
        </g>
      ))}
      {STEMS.map(({ c }, i) =>
        [0.3, 0.55, 0.78].map((t, j) => {
          const p = cubicAt(c, t);
          return <Leaf key={`${i}-${j}`} x={p.x} y={p.y} deg={p.deg} flip={(i + j) % 2 === 0} />;
        }),
      )}
      {/* the buds open one after another, from the top of the fan down to its ends */}
      {STEMS.map(({ c, end }, i) => {
        const p = cubicAt(c, 1);
        return end === "bud" ? (
          <LotusBud key={i} x={p.x} y={p.y} deg={p.deg} open={open} delay={0.55 + i * 0.16} />
        ) : (
          <Marigold key={i} x={p.x} y={p.y} r={9.5} />
        );
      })}
    </g>
  );
}

/** Lotus petals by layer: angle, length, width. */
const PETALS: { deg: number; l: number; w: number; fill: string }[] = [
  { deg: -64, l: 46, w: 15, fill: "url(#dr-petal-dark)" },
  { deg: 64, l: 46, w: 15, fill: "url(#dr-petal-dark)" },
  { deg: -32, l: 54, w: 17, fill: "url(#dr-petal)" },
  { deg: 32, l: 54, w: 17, fill: "url(#dr-petal)" },
  { deg: 0, l: 62, w: 19, fill: "url(#dr-petal)" },
];

/**
 * The symmetrical lotus-and-vine ornament above the date panels: a crimson lotus with a marigold heart,
 * stems curving out on both sides carrying leaves, lotus buds and small marigolds, all edged in gold.
 * `open` blooms the lotus (petals part and lift), opens every bud in turn, and lights a warm glow behind it.
 */
function LotusOrnament({ open, svgRef }: { open: boolean; svgRef: Ref<SVGSVGElement> }) {
  const petalStyle = (deg: number): CSSProperties => ({
    transformBox: "fill-box",
    transformOrigin: "50% 100%",
    transform: open ? `rotate(${deg === 0 ? 0 : Math.sign(deg) * 5}deg) scale(1.06)` : `rotate(${-Math.sign(deg) * 14}deg) scale(0.86)`,
    transition: "transform 1.1s cubic-bezier(0.22,1.3,0.36,1)",
  });
  return (
    <svg ref={svgRef} viewBox="-180 -122 360 150" className="mx-auto block w-full max-w-[420px] overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id="dr-gold" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#F3D990" />
          <stop offset="0.5" stopColor="#C99A45" />
          <stop offset="1" stopColor="#8C6424" />
        </linearGradient>
        <linearGradient id="dr-petal" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#6A1018" />
          <stop offset="0.55" stopColor="#A3202B" />
          <stop offset="1" stopColor="#C9566A" />
        </linearGradient>
        <linearGradient id="dr-petal-dark" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#4E0C12" />
          <stop offset="1" stopColor="#8E1C26" />
        </linearGradient>
        <linearGradient id="dr-bud" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#F2C4C6" />
          <stop offset="1" stopColor="#D9708A" />
        </linearGradient>
        <linearGradient id="dr-bud-dark" x1="0" x2="0" y1="1" y2="0">
          <stop offset="0" stopColor="#E7A9B1" />
          <stop offset="1" stopColor="#B5385A" />
        </linearGradient>
        <linearGradient id="dr-leaf" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor="#2E5626" />
          <stop offset="1" stopColor="#6E9A4E" />
        </linearGradient>
        <radialGradient id="dr-glow">
          <stop offset="0" stopColor="#FFE7A8" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="#F7B24A" stopOpacity="0.45" />
          <stop offset="1" stopColor="#F7B24A" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* warm light that wells up behind the lotus as it opens */}
      <circle
        cx="0"
        cy="-26"
        r="86"
        fill="url(#dr-glow)"
        className={open ? "animate-glow-settle" : "opacity-0"}
        style={{ transformBox: "fill-box", transformOrigin: "center" }}
      />

      <StemSide open={open} />
      <g transform="scale(-1 1)">
        <StemSide open={open} />
      </g>
      {/* centre stem with its own bud above the lotus */}
      <path d="M0 -60V-98" stroke="#C99A45" strokeWidth="2.8" opacity="0.65" />
      <path d="M0 -60V-98" stroke="#4E7A3A" strokeWidth="1.6" />
      <LotusBud x={0} y={-98} deg={-90} open={open} delay={0.4} />

      {/* the lotus */}
      {PETALS.map((p) => (
        <g key={p.deg} transform={`rotate(${p.deg})`}>
          <g style={petalStyle(p.deg)}>
            <path d={petalD(p.l, p.w)} fill={p.fill} stroke="url(#dr-gold)" strokeWidth="1.1" />
            <path d={petalD(p.l * 0.62, p.w * 0.5)} fill="#E58A98" opacity="0.38" />
            <path d={`M0 -4V${-p.l * 0.8}`} stroke="#F3D990" strokeWidth="0.5" opacity="0.55" />
          </g>
        </g>
      ))}
      <Marigold x={0} y={-6} r={11} />
      {/* gold calyx and hanging drop */}
      <path d="M-24 2C-14 12 14 12 24 2C12 7 -12 7 -24 2Z" fill="url(#dr-gold)" stroke="#8C6424" strokeWidth="0.5" />
      <path d="M0 10C-3 15 -3 18 0 21C3 18 3 15 0 10Z" fill="url(#dr-gold)" />
    </svg>
  );
}

/** Seconds each plaque's reel spins; they land left to right, a beat apart. */
const spinFor = (i: number) => 1.5 + i * 0.5;
const LAST_LANDS = spinFor(dateReveal.length - 1);

/**
 * A maroon plaque with clipped corners and a double gold rule, its name on an ivory tab. Before the reveal three
 * gold beads wait in its window; on the reveal its reel spins through the decoy values and lands on the real one.
 */
function Plaque({ label, value, spin, spinning, index }: { label: string; value: string; spin: string[]; spinning: boolean; index: number }) {
  // two passes through the decoys make the spin read as a reel, not a slide
  const cells = [...spin, ...spin, value];
  const duration = spinFor(index);
  return (
    <div className="date-plaque relative w-[30%] max-w-[170px] pb-4 pt-7 text-center sm:pb-6 sm:pt-9">
      <span aria-hidden="true" className="date-plaque__gold" />
      <span aria-hidden="true" className="date-plaque__ground" />
      <span aria-hidden="true" className="date-plaque__rule" />
      <span aria-hidden="true" className="date-plaque__ground date-plaque__ground--inner" />
      <span className="eyebrow absolute -top-3 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border border-[#C99A45] bg-[#FBF5E6] px-3 py-0.5 text-maroon shadow-sm">
        {label}
      </span>
      <div className="date-plaque__window relative mx-1.5 overflow-hidden" aria-live="polite">
        {/* waiting: three gold beads */}
        <span
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center gap-1.5"
          style={{ opacity: spinning ? 0 : 1, transition: "opacity 0.3s ease" }}
        >
          {[0, 1, 2].map((i) => (
            <span key={i} className="block h-1.5 w-1.5 rotate-45 rounded-[2px] bg-[#D9B262]" />
          ))}
        </span>
        <div
          aria-hidden={!spinning}
          className="will-change-transform"
          style={{
            opacity: spinning ? 1 : 0,
            transform: spinning ? `translateY(calc(${-(cells.length - 1)} * var(--cell)))` : "none",
            // fast at first, then slowing into place with the slightest overshoot, like a reel catching
            transition: `opacity 0.2s ease, transform ${duration}s cubic-bezier(0.12, 0.72, 0.22, 1.03)`,
          }}
        >
          {cells.map((v, k) => (
            <span
              key={k}
              className="flex h-[var(--cell)] items-center justify-center whitespace-nowrap font-display text-[1.6rem] font-semibold leading-none tracking-wide text-[#F6DC96] lining-nums [filter:drop-shadow(0_2px_6px_rgba(20,4,6,0.6))] min-[400px]:text-[1.9rem] sm:text-5xl"
              aria-hidden={k !== cells.length - 1}
            >
              {v}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A cusped plaque button: pointed ends, gold edge and a fine inner gold rule, like the invitation's own plaques. */
function PlaqueButton({ children, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { ref?: Ref<HTMLButtonElement> }) {
  return (
    <button type="button" {...props} className={`plaque-btn ${className ?? ""}`}>
      <span aria-hidden="true" className="plaque-btn__gold" />
      <span aria-hidden="true" className="plaque-btn__ground" />
      <span aria-hidden="true" className="plaque-btn__rule" />
      <span aria-hidden="true" className="plaque-btn__ground plaque-btn__ground--inner" />
      <span className="relative">{children}</span>
    </button>
  );
}

/** Pale vintage card with an antique gold border and a frieze of gold florets along the top. */
function SceneCard({ children }: { children: ReactNode }) {
  const damask = `url("data:image/svg+xml,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='56' height='56'><path d='M28 6C34 16 40 20 40 28C40 36 34 40 28 50C22 40 16 36 16 28C16 20 22 16 28 6Z' fill='none' stroke='#C9B48A' stroke-width='0.8' opacity='0.35'/><circle cx='0' cy='0' r='1.4' fill='#C9B48A' opacity='0.4'/><circle cx='56' cy='56' r='1.4' fill='#C9B48A' opacity='0.4'/></svg>",
  )}")`;
  const frieze = `url("data:image/svg+xml,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='22' height='12'><g fill='#C99A45'><path d='M11 1.5C12 4 13 5 15.5 6C13 7 12 8 11 10.5C10 8 9 7 6.5 6C9 5 10 4 11 1.5Z'/><circle cx='1' cy='6' r='1'/><circle cx='21' cy='6' r='1'/></g></svg>",
  )}")`;
  return (
    <div
      className="relative w-full overflow-hidden rounded-[30px] border border-[#C99A45]/70 px-3 pb-6 pt-10 shadow-[0_24px_50px_-30px_rgba(60,20,10,0.6)] sm:px-8 sm:pb-10 sm:pt-12"
      style={{ backgroundColor: "#F4F1E6", backgroundImage: `${damask},radial-gradient(ellipse at 50% 30%,#FBFAF3,#EEE9D9)` }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-[23px] border border-[#C99A45]/35" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-3.5 h-3 opacity-80" style={{ backgroundImage: frieze, backgroundRepeat: "repeat-x", backgroundPosition: "center" }} />
      {children}
    </div>
  );
}

/**
 * The wedding-date unveiling. Three maroon plaques wait under a lotus ornament, royal elephants either side of the
 * "Reveal the Date" plaque, while a 3D floral shower drifts across the screen. On the reveal the lotus blooms, the
 * elephants walk in, and each plaque spins like a reel and lands on its part of the date, left to right; as the
 * last one lands, "Save the Date" is written where the button was and marigolds and petals burst from the lotus.
 * Tapping the card scatters a few blossoms. Flowers fade and steer clear of the lotus, the plaques, the button and
 * (more lightly) the elephants.
 */
export function DateReveal({ onRevealed }: { onRevealed: () => void }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const panelsRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const elephantsRef = useRef<HTMLDivElement>(null);
  const shower = useRef<FloralShowerHandle>(null);
  const lastTap = useRef(0);
  const reduced = useReducedMotion();
  const [phase, setPhase] = useState<"waiting" | "spinning" | "revealed">("waiting");

  const guards = (): Guard[] => {
    const list: Guard[] = [];
    if (svgRef.current) list.push({ el: svgRef.current, alpha: 0.18 });
    if (panelsRef.current) list.push({ el: panelsRef.current, alpha: 0.12 });
    if (buttonRef.current && phase === "waiting") list.push({ el: buttonRef.current, alpha: 0.15 });
    for (const img of elephantsRef.current?.querySelectorAll("img") ?? []) list.push({ el: img, alpha: 0.5 });
    return list;
  };

  const reveal = () => {
    if (phase !== "waiting") return;
    setPhase("spinning");
    navigator.vibrate?.(12);
    window.setTimeout(
      () => {
        const r = svgRef.current?.getBoundingClientRect();
        // the lotus heart sits at (0, -6) in the ornament's viewBox (-180 -122 360 150)
        if (r) shower.current?.burst(r.left + (180 / 360) * r.width, r.top + (116 / 150) * r.height, "grand");
        setPhase("revealed");
        onRevealed();
      },
      reduced ? 0 : LAST_LANDS * 1000 - 150,
    );
  };

  const tap = (e: MouseEvent) => {
    if ((e.target as Element).closest("button") || e.timeStamp - lastTap.current < 700) return;
    lastTap.current = e.timeStamp;
    shower.current?.burst(e.clientX, e.clientY, "small");
  };

  const started = phase !== "waiting";
  const shown = phase === "revealed";
  return (
    <div ref={areaRef} onClick={reduced ? undefined : tap}>
      <SceneCard>
        <LotusOrnament open={started} svgRef={svgRef} />

        <div ref={panelsRef} className="mt-6 flex items-start justify-center gap-2.5 sm:gap-5">
          {dateReveal.map((d, i) => (
            <Plaque key={d.label} label={d.label} value={d.value} spin={d.spin} spinning={started} index={i} />
          ))}
        </div>

        <div ref={elephantsRef} className="mt-4 flex items-end justify-between gap-2">
          <img
            src={assets.elephant}
            alt=""
            aria-hidden="true"
            className={`w-[26%] max-w-[190px] drop-shadow-[0_6px_6px_rgba(60,30,10,0.18)] sm:w-[32%] ${started ? "elephant-walk" : ""}`}
          />
          {/* the button and the line that replaces it share one spot, so nothing jumps; on narrow phones they
              reach a little over the elephants' trunks */}
          <div className="relative z-10 mb-5 grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] place-items-center">
            <PlaqueButton
              ref={buttonRef}
              onClick={reveal}
              disabled={started}
              className="[grid-area:1/1]"
              style={{ opacity: started ? 0 : 1, transform: started ? "translateY(2px) scale(0.95)" : undefined, transition: "opacity 0.4s ease, transform 0.4s ease" }}
            >
              Reveal the Date
            </PlaqueButton>
            <p
              aria-hidden={!shown}
              className="pointer-events-none whitespace-nowrap font-swash text-[1.75rem] leading-none text-maroon [grid-area:1/1] min-[400px]:text-[2.1rem] sm:text-[2.6rem]"
              style={{ opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(10px)", transition: "opacity 0.9s ease 0.1s, transform 1.1s cubic-bezier(0.22,1,0.36,1) 0.1s" }}
            >
              Save the Date
            </p>
          </div>
          <img
            src={assets.elephant}
            alt=""
            aria-hidden="true"
            className={`w-[26%] max-w-[190px] -scale-x-100 drop-shadow-[0_6px_6px_rgba(60,30,10,0.18)] sm:w-[32%] ${started ? "elephant-walk" : ""}`}
          />
        </div>
      </SceneCard>
      {!reduced && <FloralShower area={areaRef} guards={guards} handle={shower} />}
    </div>
  );
}
