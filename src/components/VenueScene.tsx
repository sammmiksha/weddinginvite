import { useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";

/**
 * The royal venue behind the crest: an original, code-drawn courtyard in a soft painted style, in the crest's own
 * palette. Back to front: sky and drifting clouds, a hazy palace skyline on the horizon, a reflecting pool with
 * lotuses and the skyline's reflection, arched marble colonnades either side with cypresses, bougainvillea and
 * marigold swags, flowering trees in the upper corners, and — framing the crest itself — the mandap: a carved
 * cornice across the top with marigold strings, ivory drapes either side, and marble steps lit with diyas.
 *
 * Every layer is its own element so phones can reposition rather than shrink it: the cornice spans the screen,
 * the drapes become slivers at the edges, the colonnades are cropped to their nearest arches. The scene feathers
 * into the page's parchment inside the gold border. Depth comes from CSS variables on the hero: --sy (page scroll)
 * and --px/--py (pointer, desktop) move each layer at its own rate.
 */

/** Small seeded PRNG so the hand-placed-looking scatter (blossoms, beads) is the same on every visit. */
function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r1 = (n: number) => Math.round(n * 10) / 10;

const MARIGOLD = ["#f2a23a", "#f6c445"];
const BLOSSOM = ["#f3b7c3", "#e996a8", "#fbe3e8", "#ffffff", "#f6c9d2"];
const LEAF = ["#5d7f4f", "#4b6b45", "#6f9160", "#3f5f3c"];
const GOLD = "#d6b264";

// ───────────────────────────── sky, clouds, skyline ─────────────────────────────

const CLOUDS = [
  { top: "6%", left: "4%", w: "26%", dur: 95, delay: -20 },
  { top: "15%", left: "58%", w: "30%", dur: 120, delay: -60 },
  { top: "28%", left: "18%", w: "20%", dur: 105, delay: -35 },
  { top: "4%", left: "72%", w: "18%", dur: 85, delay: -10 },
  { top: "33%", left: "70%", w: "22%", dur: 110, delay: -80 },
];

/** A low hazy palace on the horizon: walls, a central onion dome with minarets, chhatris along the walls. */
function Skyline({ className, style }: { className?: string; style?: CSSProperties }) {
  const chhatri = (x: number, y: number, s: number) => (
    <g key={x}>
      <rect x={x - 22 * s} y={y} width={44 * s} height={6 * s} />
      {[-16, -5, 5, 16].map((dx) => (
        <rect key={dx} x={x + dx * s - 1.5 * s} y={y - 22 * s} width={3 * s} height={22 * s} />
      ))}
      <path d={`M${x - 22 * s} ${y - 22 * s}h${44 * s}v-4h${-44 * s}Z`} />
      <path d={`M${x - 18 * s} ${y - 26 * s}C${x - 18 * s} ${y - 44 * s} ${x - 6 * s} ${y - 50 * s} ${x} ${y - 58 * s}C${x + 6 * s} ${y - 50 * s} ${x + 18 * s} ${y - 44 * s} ${x + 18 * s} ${y - 26 * s}Z`} fill="#f6ebde" />
      <line x1={x} y1={y - 58 * s} x2={x} y2={y - 66 * s} stroke={GOLD} strokeWidth={1.5 * s} />
    </g>
  );
  return (
    // 2400 wide around the palace at x = 600, so phones can crop the sides and keep the palace whole
    <svg viewBox="-600 0 2400 200" preserveAspectRatio="xMidYMax slice" className={className} style={style} aria-hidden="true">
      <g fill="#ecd8c4">
        {/* the long wall with merlons */}
        <rect x="-600" y="150" width="2400" height="50" />
        {Array.from({ length: 100 }, (_, i) => (
          <rect key={i} x={i * 24 - 596} y="143" width="12" height="8" />
        ))}
        {/* the central block, its minarets and onion dome */}
        <rect x="470" y="96" width="260" height="56" />
        <rect x="452" y="44" width="16" height="108" />
        <rect x="732" y="44" width="16" height="108" />
        <path d="M448 46c0-14 8-20 12-30 4 10 12 16 12 30Z M728 46c0-14 8-20 12-30 4 10 12 16 12 30Z" fill="#f6ebde" />
        <rect x="540" y="84" width="120" height="14" />
        <path d="M536 86C530 50 572 34 600 6C628 34 670 50 664 86Z" fill="#f6ebde" />
        {[-260, -60, 200, 330, 870, 1000, 1260, 1460].map((x) => chhatri(x, 150, 1))}
      </g>
      {/* arched openings along the wall and the block */}
      <g fill="#ddc3aa">
        {Array.from({ length: 44 }, (_, i) => {
          const x = -570 + i * 54;
          if (x > 440 && x < 760) return null;
          return <path key={i} d={`M${x} 196v-24c0-8 6-12 9-16 3 4 9 8 9 16v24Z`} />;
        })}
        {[500, 540, 580, 620, 660, 700].map((x) => (
          <path key={x} d={`M${x - 10} 150v-28c0-10 7-14 10-19 3 5 10 9 10 19v28Z`} />
        ))}
      </g>
      <g stroke={GOLD} strokeWidth="2">
        <line x1="600" y1="6" x2="600" y2="-8" />
        <line x1="460" y1="16" x2="460" y2="6" />
        <line x1="740" y1="16" x2="740" y2="6" />
      </g>
    </svg>
  );
}

// ───────────────────────────── colonnade ─────────────────────────────

/**
 * The left-hand arcade in perspective (the right one is the same drawing mirrored): an ivory marble wall whose
 * pointed arches shrink towards the vanishing point, a parapet with small domes over each pillar, marigold swags
 * and a hanging lantern in every bay, cypresses and flowering shrubs in front, bougainvillea spilling over the top.
 */
const CW = 600;
const yTop = (x: number) => 40 + 0.27 * x;
const yBot = (x: number) => 500 - 0.3 * x;
const hAt = (x: number) => yBot(x) - yTop(x);
const BAYS = (() => {
  const xs = [0];
  let w = 128;
  while (w >= 16 && xs[xs.length - 1] + w < CW) {
    xs.push(xs[xs.length - 1] + w);
    w *= 0.8;
  }
  xs.push(CW);
  return xs;
})();

function Colonnade({ className, style }: { className?: string; style?: CSSProperties }) {
  const rand = rng(11);
  const bays: ReactNode[] = [];
  for (let k = 0; k < BAYS.length - 1; k++) {
    const x0 = BAYS[k];
    const x1 = BAYS[k + 1];
    const pw = (x1 - x0) * 0.2;
    const xa = x0 + pw / 2;
    const xb = x1 - pw / 2;
    const xm = (xa + xb) / 2;
    const [ha, hb, hm] = [hAt(xa), hAt(xb), hAt(xm)];
    const sa = yTop(xa) + 0.36 * ha;
    const sb = yTop(xb) + 0.36 * hb;
    const ap = yTop(xm) + 0.15 * hm;
    const span = xb - xa;
    const d = `M${r1(xa)} ${r1(yBot(xa))}L${r1(xa)} ${r1(sa)}C${r1(xa)} ${r1(sa - 0.12 * ha)} ${r1(xm - 0.22 * span)} ${r1(ap + 0.04 * hm)} ${r1(xm)} ${r1(ap)}C${r1(xm + 0.22 * span)} ${r1(ap + 0.04 * hm)} ${r1(xb)} ${r1(sb - 0.12 * hb)} ${r1(xb)} ${r1(sb)}L${r1(xb)} ${r1(yBot(xb))}Z`;
    // the swag hangs from pillar to pillar, dipping under the arch's crown
    const p0 = [x0, yTop(x0) + 0.07 * hAt(x0)];
    const p2 = [x1, yTop(x1) + 0.07 * hAt(x1)];
    const c = [xm, yTop(xm) + 0.2 * hm];
    const beads = Array.from({ length: 11 }, (_, i) => {
      const t = i / 10;
      const x = (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0];
      const y = (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1];
      return <circle key={i} cx={r1(x)} cy={r1(y)} r={r1(0.017 * hAt(x))} fill={MARIGOLD[i % 2]} />;
    });
    const lt = ap + 0.1 * hm;
    bays.push(
      <g key={k}>
        <path d={d} fill="url(#vs-arch)" stroke="#dcbd7a" strokeWidth={r1(Math.max(0.6, 0.01 * hm))} />
        <line x1={r1(xm)} y1={r1(ap)} x2={r1(xm)} y2={r1(lt)} stroke={GOLD} strokeWidth={r1(Math.max(0.4, 0.004 * hm))} />
        <rect x={r1(xm - 0.022 * hm)} y={r1(lt)} width={r1(0.044 * hm)} height={r1(0.07 * hm)} rx={r1(0.01 * hm)} fill="#e7c06a" />
        <circle cx={r1(xm)} cy={r1(lt + 0.035 * hm)} r={r1(0.05 * hm)} fill="url(#vs-glow)" />
        {beads}
      </g>,
    );
  }
  const domes = BAYS.map((x) => {
    const h = hAt(x);
    const cy = yTop(x) - 0.07 * h;
    const r = 0.05 * h;
    return (
      <g key={x}>
        <path d={`M${r1(x - r)} ${r1(cy)}C${r1(x - r)} ${r1(cy - r * 1.1)} ${r1(x - r * 0.2)} ${r1(cy - r * 1.3)} ${r1(x)} ${r1(cy - r * 1.9)}C${r1(x + r * 0.2)} ${r1(cy - r * 1.3)} ${r1(x + r)} ${r1(cy - r * 1.1)} ${r1(x + r)} ${r1(cy)}Z`} fill="#f8f2e8" stroke="#e2cc94" strokeWidth={r1(Math.max(0.5, 0.006 * h))} />
        <line x1={r1(x)} y1={r1(cy - r * 1.9)} x2={r1(x)} y2={r1(cy - r * 2.4)} stroke={GOLD} strokeWidth={r1(Math.max(0.5, 0.008 * h))} />
      </g>
    );
  });
  // cypresses and their shrubs, standing on the walk in front of the nearest bays
  const trees = [34, 190, 330, 438].map((x, i) => {
    const base = yBot(x) + 14;
    const H = hAt(x) * (0.98 - i * 0.04);
    const W = hAt(x) * 0.15;
    const shrub = Array.from({ length: 26 }, (_, j) => {
      const a = rand() * Math.PI;
      const rr = rand();
      return (
        <circle
          key={j}
          cx={r1(x + Math.cos(a) * W * 1.2 * rr)}
          cy={r1(base - Math.sin(a) * W * 0.55 * rr)}
          r={r1(W * (0.1 + rand() * 0.12))}
          fill={j < 12 ? LEAF[j % LEAF.length] : BLOSSOM[j % BLOSSOM.length]}
        />
      );
    });
    return (
      <g key={x}>
        <path
          d={`M${r1(x)} ${r1(base - H)}C${r1(x + W * 0.38)} ${r1(base - H * 0.74)} ${r1(x + W * 0.56)} ${r1(base - H * 0.3)} ${r1(x + W * 0.3)} ${r1(base)}L${r1(x - W * 0.3)} ${r1(base)}C${r1(x - W * 0.56)} ${r1(base - H * 0.3)} ${r1(x - W * 0.38)} ${r1(base - H * 0.74)} ${r1(x)} ${r1(base - H)}Z`}
          fill="url(#vs-cypress)"
        />
        <path d={`M${r1(x - W * 0.05)} ${r1(base - H * 0.85)}C${r1(x + W * 0.12)} ${r1(base - H * 0.5)} ${r1(x + W * 0.2)} ${r1(base - H * 0.25)} ${r1(x + W * 0.12)} ${r1(base)}`} stroke="#6f9160" strokeOpacity="0.45" strokeWidth={r1(W * 0.12)} fill="none" />
        {shrub}
      </g>
    );
  });
  // bougainvillea spilling over the parapet
  const spill = [70, 205, 320].flatMap((x, i) =>
    Array.from({ length: 34 }, (_, j) => {
      const h = hAt(x);
      return (
        <circle
          key={`${i}-${j}`}
          cx={r1(x + (rand() - 0.5) * h * 0.34)}
          cy={r1(yTop(x) - 0.06 * h + rand() * h * 0.16 * (j % 3 === 0 ? 1.6 : 1))}
          r={r1(h * (0.012 + rand() * 0.016))}
          fill={j % 4 === 0 ? LEAF[j % LEAF.length] : BLOSSOM[(j + i) % 3]}
        />
      );
    }),
  );

  return (
    <svg viewBox="0 0 600 520" preserveAspectRatio="xMinYMid slice" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id="vs-wall" x1="0" x2="1">
          <stop offset="0" stopColor="#faf5ec" />
          <stop offset="1" stopColor="#efe6d9" />
        </linearGradient>
        <linearGradient id="vs-arch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#d6bd98" />
          <stop offset="0.6" stopColor="#e3cfb1" />
          <stop offset="1" stopColor="#c9ad86" />
        </linearGradient>
        <radialGradient id="vs-glow">
          <stop offset="0" stopColor="#ffe6a8" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffe6a8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="vs-cypress" x1="0" x2="1">
          <stop offset="0" stopColor="#3c5a39" />
          <stop offset="0.55" stopColor="#56794b" />
          <stop offset="1" stopColor="#38533a" />
        </linearGradient>
      </defs>
      {/* the walk along the arcade */}
      <path d={`M0 ${yBot(0)}L${CW} ${yBot(CW)}L${CW} ${yBot(CW) + 8}L0 ${yBot(0) + 34}Z`} fill="#ebdfcd" />
      {/* parapet and wall */}
      <path d={`M0 ${r1(yTop(0) - 0.07 * hAt(0))}L${CW} ${r1(yTop(CW) - 0.07 * hAt(CW))}L${CW} ${yBot(CW)}L0 ${yBot(0)}Z`} fill="url(#vs-wall)" />
      <path d={`M0 ${yTop(0)}L${CW} ${yTop(CW)}`} stroke={GOLD} strokeWidth="2.2" />
      <path d={`M0 ${r1(yTop(0) - 0.07 * hAt(0))}L${CW} ${r1(yTop(CW) - 0.07 * hAt(CW))}`} stroke="#e2cc94" strokeWidth="1.4" />
      {bays}
      {domes}
      {spill}
      <g className="vs-cypress">{trees}</g>
    </svg>
  );
}

// ───────────────────────────── flowering corner trees ─────────────────────────────

/** A blossoming tree leaning in from the upper corner: a dark trunk and a cloud of leaves and pink-and-white flowers. */
function BlossomTree({ className, style }: { className?: string; style?: CSSProperties }) {
  const rand = rng(5);
  const blobs = [
    [120, 120, 120],
    [250, 80, 85],
    [60, 50, 100],
    [190, 190, 70],
  ];
  const dots = (n: number, rMin: number, rMax: number, colours: string[]) =>
    Array.from({ length: n }, (_, i) => {
      const [bx, by, br] = blobs[i % blobs.length];
      const a = rand() * Math.PI * 2;
      const d = Math.sqrt(rand()) * br;
      return <circle key={i} cx={r1(bx + Math.cos(a) * d)} cy={r1(by + Math.sin(a) * d * 0.8)} r={r1(rMin + rand() * (rMax - rMin))} fill={colours[i % colours.length]} />;
    });
  return (
    <svg viewBox="0 0 400 320" className={className} style={style} aria-hidden="true">
      <path d="M-10 300C40 260 70 220 110 170C130 145 150 130 190 110" stroke="#6e5240" strokeWidth="14" fill="none" strokeLinecap="round" />
      <path d="M90 190C70 160 60 130 40 110M150 140C190 150 220 150 260 120" stroke="#6e5240" strokeWidth="6" fill="none" strokeLinecap="round" />
      <g opacity="0.95">{dots(110, 9, 17, LEAF)}</g>
      {dots(230, 4, 9, BLOSSOM)}
    </svg>
  );
}

// ───────────────────────────── the mandap ─────────────────────────────

/** A string of marigolds hanging straight down, ending in a rosebud and a little gold tassel. */
function Ladi({ x, y, len }: { x: number; y: number; len: number }) {
  const n = Math.floor(len / 11);
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={x} cy={y + i * 11} r="5.4" fill={MARIGOLD[i % 2]} />
      ))}
      <circle cx={x} cy={y + n * 11 + 2} r="6.5" fill="#e996a8" />
      <path d={`M${x - 3} ${y + n * 11 + 8}h6l-3 12Z`} fill={GOLD} />
    </g>
  );
}

/** A marigold swag between two points, with roses at its ends and middle. */
function Swag({ x0, x1, y, dip }: { x0: number; x1: number; y: number; dip: number }) {
  const cx = (x0 + x1) / 2;
  const n = Math.round((x1 - x0) / 13);
  return (
    <g>
      {Array.from({ length: n + 1 }, (_, i) => {
        const t = i / n;
        const px = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1;
        const py = (1 - t) ** 2 * y + 2 * (1 - t) * t * (y + dip * 2) + t * t * y;
        const rose = i === 0 || i === n || i === Math.round(n / 2);
        return <circle key={i} cx={r1(px)} cy={r1(py)} r={rose ? 9 : 7} fill={rose ? "#e47f98" : MARIGOLD[i % 2]} />;
      })}
    </g>
  );
}

/**
 * The mandap's carved cornice across the top: side chhatri domes, a marble band with gold mouldings and carved
 * florets, a gold jhalar fringe with maroon beads, marigold swags and hanging strings. Ganesh sits at its centre.
 */
function Cornice({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 1000 200" className={className} style={style} overflow="visible" aria-hidden="true">
      <defs>
        <linearGradient id="vs-band" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fbf7ef" />
          <stop offset="1" stopColor="#efe4d3" />
        </linearGradient>
        <linearGradient id="vs-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0d48e" />
          <stop offset="1" stopColor="#b88a37" />
        </linearGradient>
      </defs>
      {[110, 890].map((x) => (
        <g key={x}>
          <rect x={x - 48} y="44" width="96" height="16" fill="#f3eadc" stroke="#e2cc94" />
          <path d={`M${x - 44} 46C${x - 46} 14 ${x - 14} 2 ${x} -22C${x + 14} 2 ${x + 46} 14 ${x + 44} 46Z`} fill="#f8f2e8" stroke="#e2cc94" strokeWidth="1.5" />
          <line x1={x} y1="-22" x2={x} y2="-40" stroke={GOLD} strokeWidth="3" />
          <circle cx={x} cy="-42" r="4" fill={GOLD} />
        </g>
      ))}
      <rect x="0" y="54" width="1000" height="8" fill="url(#vs-gold)" />
      <rect x="0" y="62" width="1000" height="56" fill="url(#vs-band)" />
      <rect x="0" y="118" width="1000" height="7" fill="url(#vs-gold)" />
      {/* carved rosettes along the band, small and pale like relief work, joined by a fine trellis line */}
      <line x1="0" y1="90" x2="1000" y2="90" stroke="#e8d6a8" strokeWidth="1" />
      <g fill="#e8d3a0" stroke="#d9bf86" strokeWidth="0.6">
        {Array.from({ length: 20 }, (_, i) => {
          const x = 25 + i * 50;
          if (x > 420 && x < 580) return null;
          return (
            <g key={i} transform={`translate(${x} 90)`}>
              {[0, 90, 180, 270].map((r) => (
                <path key={r} d="M0 0c-3-3-3-8 0-11 3 3 3 8 0 11Z" transform={`rotate(${r})`} />
              ))}
              <circle r="2.2" fill="#c9a24e" stroke="none" />
            </g>
          );
        })}
      </g>
      <line x1="0" y1="66" x2="1000" y2="66" stroke="#8e2234" strokeOpacity="0.35" strokeWidth="1.2" />
      <line x1="0" y1="114" x2="1000" y2="114" stroke="#8e2234" strokeOpacity="0.35" strokeWidth="1.2" />
      {/* jhalar: a fringe of gold scallops with maroon beads */}
      <g>
        {Array.from({ length: 40 }, (_, i) => {
          const x = i * 25 + 12.5;
          return (
            <g key={i}>
              <path d={`M${x - 12.5} 125a12.5 12.5 0 0 0 25 0Z`} fill="url(#vs-gold)" />
              <circle cx={x} cy="145" r="3" fill="#8e2234" />
            </g>
          );
        })}
      </g>
      <Swag x0={20} x1={340} y={150} dip={30} />
      <Swag x0={660} x1={980} y={150} dip={30} />
      {[
        [30, 150],
        [180, 230],
        [330, 70],
        [670, 70],
        [820, 230],
        [970, 150],
      ].map(([x, len]) => (
        <Ladi key={x} x={x} y={156} len={len} />
      ))}
    </svg>
  );
}

/** An ivory drape gathered at a gold tie, its maroon lining showing along the inner edge. */
function Drape({ className, style }: { className?: string; style?: CSSProperties }) {
  const edge = "M160 0C150 210 70 380 52 520C62 700 112 880 140 1000";
  return (
    <svg viewBox="0 0 160 1000" preserveAspectRatio="none" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id="vs-cloth" x1="0" x2="1">
          <stop offset="0" stopColor="#efe2d0" />
          <stop offset="0.45" stopColor="#fdf9f2" />
          <stop offset="1" stopColor="#f3e6d6" />
        </linearGradient>
      </defs>
      <path d={`M0 0L160 0${edge.slice(edge.indexOf("C"))}L0 1000Z`} fill="url(#vs-cloth)" />
      {[18, 38, 62].map((dx) => (
        <path
          key={dx}
          d={`M${dx} 0C${dx - 2} 210 ${dx * 0.5} 380 ${dx * 0.35 + 20} 520C${dx * 0.5 + 22} 700 ${dx + 30} 880 ${dx + 40} 1000`}
          stroke="#c9ab88"
          strokeOpacity="0.32"
          strokeWidth="5"
          vectorEffect="non-scaling-stroke"
          fill="none"
        />
      ))}
      <path d={edge} stroke="#7a1e2c" strokeWidth="5" vectorEffect="non-scaling-stroke" fill="none" />
      <path d={edge} stroke={GOLD} strokeWidth="1.6" vectorEffect="non-scaling-stroke" fill="none" transform="translate(-4 0)" />
      {/* the gold tie and its tassel */}
      <path d="M0 500C20 506 40 508 58 504L58 536C40 540 20 538 0 532Z" fill="url(#vs-tie)" />
      <path d="M50 536L48 600M54 536L56 604M58 536L62 598" stroke={GOLD} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <defs>
        <linearGradient id="vs-tie" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f0d48e" />
          <stop offset="1" stopColor="#b88a37" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** Marble steps along the foot of the scene, with gold nosings. */
function Steps({ className, style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 1000 140" preserveAspectRatio="none" className={className} style={style} aria-hidden="true">
      <rect y="0" width="1000" height="42" fill="#f5eee3" />
      <rect y="42" width="1000" height="44" fill="#efe5d7" />
      <rect y="86" width="1000" height="54" fill="#e9decd" />
      {[0, 42, 86].map((y) => (
        <line key={y} x1="0" x2="1000" y1={y + 1} y2={y + 1} stroke={GOLD} strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}

/** A gold urn heaped with roses and jasmine. */
function Urn({ className, style }: { className?: string; style?: CSSProperties }) {
  const rand = rng(23);
  return (
    <svg viewBox="0 0 120 130" className={className} style={style} aria-hidden="true">
      <path d="M30 70h60c0 26-10 40-22 46h-16C40 110 30 96 30 70Z" fill="url(#vs-urn)" />
      <rect x="44" y="114" width="32" height="10" rx="3" fill="#b88a37" />
      <rect x="26" y="64" width="68" height="9" rx="4" fill="#e7c06a" />
      {Array.from({ length: 40 }, (_, i) => {
        const a = Math.PI + rand() * Math.PI;
        const d = Math.sqrt(rand());
        return <circle key={i} cx={r1(60 + Math.cos(a) * 44 * d)} cy={r1(66 + Math.sin(a) * 40 * d)} r={r1(5 + rand() * 5)} fill={i < 12 ? LEAF[i % 4] : BLOSSOM[i % BLOSSOM.length]} />;
      })}
      <defs>
        <linearGradient id="vs-urn" x1="0" x2="1">
          <stop offset="0" stopColor="#b88a37" />
          <stop offset="0.45" stopColor="#f0d48e" />
          <stop offset="1" stopColor="#a87a2e" />
        </linearGradient>
      </defs>
    </svg>
  );
}

/** A clay-and-gold diya with a flickering flame and halo. */
function Diya({ style }: { style?: CSSProperties }) {
  return (
    <span className="vs-diya" style={style} aria-hidden="true">
      <span className="vs-diya__halo" />
      <span className="vs-diya__flame" />
      <span className="vs-diya__bowl" />
    </span>
  );
}

/** A pink lotus resting on the water. */
function Lotus({ style }: { style?: CSSProperties }) {
  return (
    <svg viewBox="0 0 60 30" className="vs-lotus" style={style} aria-hidden="true">
      <ellipse cx="30" cy="25" rx="27" ry="5" fill="#7aa58c" opacity="0.7" />
      <path d="M30 4c5 6 6 13 0 20-6-7-5-14 0-20Z" fill="#f3b7c3" />
      <path d="M29 24c-8-2-15-7-17-15 8 1 14 6 17 15ZM31 24c8-2 15-7 17-15-8 1-14 6-17 15Z" fill="#e996a8" />
      <path d="M28 25c-10 0-18-3-22-8 9-1 17 2 22 8ZM32 25c10 0 18-3 22-8-9-1-17 2-22 8Z" fill="#f6c9d2" />
    </svg>
  );
}

const LOTUSES = [
  { left: "9%", top: "40%", w: "5%" },
  { left: "20%", top: "62%", w: "4%" },
  { left: "76%", top: "52%", w: "4.5%" },
  { left: "88%", top: "30%", w: "3.5%" },
  { left: "30%", top: "22%", w: "3%" },
  { left: "66%", top: "20%", w: "3%" },
];
/** Diya positions along the top step, kept clear of the centre where the buttons sit. */
const DIYAS = [6, 13, 20, 27, 73, 80, 87, 94];

export function VenueScene() {
  const ref = useRef<HTMLDivElement>(null);

  // the mandap is sized to frame the crest: a little wider than it on large screens, edge to edge on phones
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      const crest = Math.min(window.innerWidth, window.innerHeight - 330, 720);
      const mandap = window.innerWidth < 640 ? w * 1.1 : Math.min(crest * 1.5, w * 1.04);
      el.style.setProperty("--mw", `${Math.round(mandap)}px`);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <div ref={ref} className="venue" aria-hidden="true">
      {/* the far world: sky, clouds, the palace on the horizon */}
      <div className="vs-layer vs-sky">
        {CLOUDS.map((c, i) => (
          <span key={i} className="vs-cloud" style={{ top: c.top, left: c.left, width: c.w, animationDuration: `${c.dur}s`, animationDelay: `${c.delay}s` }} />
        ))}
      </div>
      <Skyline className="vs-layer vs-skyline" />

      {/* the reflecting pool, with the skyline mirrored in it */}
      <div className="vs-layer vs-pool">
        <Skyline className="vs-reflection" />
        {[18, 34, 52, 70].map((t, i) => (
          <span key={t} className="vs-shimmer" style={{ top: `${t}%`, left: `${12 + ((i * 23) % 50)}%`, animationDelay: `${-i * 2.3}s` }} />
        ))}
        {LOTUSES.map((l, i) => (
          <Lotus key={i} style={{ left: l.left, top: l.top, width: l.w }} />
        ))}
      </div>

      <Colonnade className="vs-layer vs-colonnade vs-colonnade--l" />
      <Colonnade className="vs-layer vs-colonnade vs-colonnade--r" />
      <BlossomTree className="vs-layer vs-tree vs-tree--l" />
      <BlossomTree className="vs-layer vs-tree vs-tree--r" />

      {/* the mandap around the crest */}
      <div className="vs-layer vs-steps">
        <Steps className="absolute inset-0 h-full w-full" />
        {DIYAS.map((x, i) => (
          <Diya key={x} style={{ left: `${x}%`, "--d": `${-i * 0.37}s` } as CSSProperties} />
        ))}
      </div>
      <Drape className="vs-layer vs-drape vs-drape--l" />
      <Drape className="vs-layer vs-drape vs-drape--r" />
      <Urn className="vs-layer vs-urn vs-urn--l" />
      <Urn className="vs-layer vs-urn vs-urn--r" />
      <Cornice className="vs-layer vs-cornice" />

      {/* ivory light behind the buttons, so they read on the steps */}
      <div className="vs-mist" />
    </div>
  );
}
