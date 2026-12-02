// Preview of designs for the No Nazar frame at the start of Our Story (Gallery.tsx). Not part of the invitation:
// open /preview/nazar.html on the dev server. Every design is drawn here in SVG; the frame is the gallery's own.

import { StrictMode, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { assets } from "../content";
import "../index.css";

const GOLD = "#C9A24A";
const NAVY = "#0E1A33";

/** Shared glass colours for every evil eye. */
function EyeDefs() {
  return (
    <defs>
      <radialGradient id="nz-cobalt" cx="35%" cy="30%" r="75%">
        <stop offset="0" stopColor="#5A8FEA" />
        <stop offset="0.55" stopColor="#1F4FB8" />
        <stop offset="1" stopColor="#102C72" />
      </radialGradient>
      <radialGradient id="nz-sky" cx="40%" cy="35%" r="70%">
        <stop offset="0" stopColor="#A9DCF7" />
        <stop offset="1" stopColor="#3A97D6" />
      </radialGradient>
      <radialGradient id="nz-white" cx="40%" cy="35%" r="70%">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E4EAF3" />
      </radialGradient>
      <linearGradient id="nz-gold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#F8E7AE" />
        <stop offset="0.5" stopColor={GOLD} />
        <stop offset="1" stopColor="#9C7428" />
      </linearGradient>
      <radialGradient id="nz-glow" cx="50%" cy="50%" r="50%">
        <stop offset="0" stopColor="#7FB6F0" stopOpacity="0.35" />
        <stop offset="1" stopColor="#7FB6F0" stopOpacity="0" />
      </radialGradient>
    </defs>
  );
}

/** One glass nazar bead centred on (cx, cy): cobalt, white, sky, navy, a glint and a gold rim. */
function Bead({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill="url(#nz-cobalt)" stroke="url(#nz-gold)" strokeWidth={r * 0.06} />
      <circle cx={cx} cy={cy} r={r * 0.64} fill="url(#nz-white)" />
      <circle cx={cx} cy={cy} r={r * 0.44} fill="url(#nz-sky)" />
      <circle cx={cx} cy={cy} r={r * 0.22} fill={NAVY} />
      <ellipse cx={cx - r * 0.34} cy={cy - r * 0.42} rx={r * 0.26} ry={r * 0.12} fill="#fff" opacity="0.6" transform={`rotate(-35 ${cx - r * 0.34} ${cy - r * 0.42})`} />
      <circle cx={cx + r * 0.08} cy={cy - r * 0.08} r={r * 0.06} fill="#fff" opacity="0.8" />
    </g>
  );
}

/** A tassel hanging from (x, y): a gold cap and red silk threads. */
function Tassel({ x, y, len = 18 }: { x: number; y: number; len?: number }) {
  return (
    <g>
      {[-4, -2, 0, 2, 4].map((d) => (
        <path key={d} d={`M${x} ${y + 3}Q${x + d * 0.6} ${y + len * 0.6} ${x + d} ${y + len}`} stroke="#B8332E" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      ))}
      <path d={`M${x - 3.5} ${y}h7l-1.5 4h-4z`} fill="url(#nz-gold)" />
      <circle cx={x} cy={y - 1.5} r="2" fill="url(#nz-gold)" />
    </g>
  );
}

/* ---------------------------------------------------------------- the designs */

/** 1. The bead itself, larger and glassy, on a red thread with a gold loop and a tassel, a soft blue glow behind. */
function GlassBead() {
  return (
    <svg viewBox="0 0 100 130" className="h-[88%]" aria-hidden="true">
      <EyeDefs />
      <circle cx="50" cy="64" r="48" fill="url(#nz-glow)" />
      <path d="M50 0V26" stroke="#B8332E" strokeWidth="1.6" />
      <circle cx="50" cy="28" r="3.5" fill="none" stroke="url(#nz-gold)" strokeWidth="1.6" />
      <Bead cx={50} cy={64} r={30} />
      <circle cx="50" cy="99" r="3" fill="url(#nz-gold)" />
      <Tassel x={50} y={105} len={20} />
    </svg>
  );
}

/** 2. A hamsa: a cobalt hand with gold filigree and an evil eye in the palm, beads hanging below. */
function Hamsa() {
  const hand =
    "M50 114C36 114 25 105 23 90C15 86 10 78 13 71C16 65 22 67 25 72L31 76L31 36C31 28 43 28 43 36L44 30C44 21 56 21 56 30L57 36C57 28 69 28 69 36L69 76L75 72C78 67 84 65 87 71C90 78 85 86 77 90C75 105 64 114 50 114Z";
  return (
    <svg viewBox="0 0 100 135" className="h-[88%]" aria-hidden="true">
      <EyeDefs />
      <path d={hand} fill="url(#nz-cobalt)" stroke="url(#nz-gold)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d={hand} fill="none" stroke="#F8E7AE" strokeWidth="0.6" strokeDasharray="1 2.4" transform="translate(50 70) scale(0.9) translate(-50 -70)" />
      <path d="M43.5 37V60M56.5 37V60" stroke="url(#nz-gold)" strokeWidth="1" />
      {[40, 47, 54].map((y) => (
        <g key={y}>
          <circle cx="37" cy={y} r="1.2" fill="#F8E7AE" />
          <circle cx="50" cy={y - 6} r="1.2" fill="#F8E7AE" />
          <circle cx="63" cy={y} r="1.2" fill="#F8E7AE" />
        </g>
      ))}
      <path d="M33 86Q50 70 67 86Q50 102 33 86Z" fill="url(#nz-white)" stroke="url(#nz-gold)" strokeWidth="1.4" />
      <circle cx="50" cy="86" r="8" fill="url(#nz-sky)" />
      <circle cx="50" cy="86" r="3.8" fill={NAVY} />
      <circle cx="47.5" cy="83.5" r="1.4" fill="#fff" opacity="0.85" />
      <path d="M50 114V120" stroke="#B8332E" strokeWidth="1.4" />
      <Bead cx={50} cy={125} r={5} />
    </svg>
  );
}

/** 3. A nazar hanging: evil-eye beads and gold beads strung on red silk, ending in a tassel. */
function BeadString() {
  const beads = [
    { y: 18, eye: false },
    { y: 34, eye: true },
    { y: 52, eye: false },
    { y: 70, eye: true },
    { y: 88, eye: false },
  ];
  return (
    <svg viewBox="0 0 60 130" className="h-[90%]" aria-hidden="true">
      <EyeDefs />
      <path d="M30 0V108" stroke="#B8332E" strokeWidth="1.6" />
      <circle cx="30" cy="6" r="3" fill="none" stroke="url(#nz-gold)" strokeWidth="1.4" />
      {beads.map((b) => (b.eye ? <Bead key={b.y} cx={30} cy={b.y} r={11} /> : <circle key={b.y} cx="30" cy={b.y} r="4" fill="url(#nz-gold)" />))}
      <Bead cx={30} cy={100} r={6} />
      <Tassel x={30} y={108} len={18} />
    </svg>
  );
}

/** 4. An almond eye in a gold sunburst: the evil eye as a jewel, rays and a ring of dots round it. */
function SunburstEye() {
  return (
    <svg viewBox="0 0 120 120" className="w-[88%]" aria-hidden="true">
      <EyeDefs />
      <circle cx="60" cy="60" r="56" fill="url(#nz-glow)" />
      {Array.from({ length: 24 }, (_, i) => (
        <path key={i} d="M60 6L62.2 22H57.8Z" fill="url(#nz-gold)" opacity={i % 2 ? 0.55 : 1} transform={`rotate(${i * 15} 60 60)`} />
      ))}
      <circle cx="60" cy="60" r="36" fill="#FBF6EA" stroke="url(#nz-gold)" strokeWidth="1.6" />
      {Array.from({ length: 32 }, (_, i) => (
        <circle key={i} cx="60" cy="27.5" r="1" fill={GOLD} transform={`rotate(${i * 11.25} 60 60)`} />
      ))}
      <path d="M30 60Q60 34 90 60Q60 86 30 60Z" fill="url(#nz-white)" stroke={NAVY} strokeWidth="1.6" />
      {[-3, -1.5, 0, 1.5, 3].map((k) => (
        <path key={k} d={`M${60 + k * 7} ${47.5 - Math.abs(k) * 0.6}l${k * 0.8} -5`} stroke={NAVY} strokeWidth="1.2" strokeLinecap="round" />
      ))}
      <circle cx="60" cy="60" r="12" fill="url(#nz-cobalt)" />
      <circle cx="60" cy="60" r="7.5" fill="url(#nz-sky)" />
      <circle cx="60" cy="60" r="3.8" fill={NAVY} />
      <circle cx="57" cy="57" r="1.6" fill="#fff" opacity="0.9" />
    </svg>
  );
}

/** 5. A wreath of small nazar beads and gold beads round one large bead. */
function BeadWreath() {
  return (
    <svg viewBox="0 0 120 120" className="w-[88%]" aria-hidden="true">
      <EyeDefs />
      <circle cx="60" cy="60" r="44" fill="none" stroke="#B8332E" strokeWidth="1.2" />
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const x = 60 + Math.cos(a) * 44;
        const y = 60 + Math.sin(a) * 44;
        return i % 2 ? <circle key={i} cx={x} cy={y} r="3.4" fill="url(#nz-gold)" /> : <Bead key={i} cx={x} cy={y} r={8} />;
      })}
      <Bead cx={60} cy={60} r={22} />
    </svg>
  );
}

/* ---------------------------------------------------------------- the gallery's frame */

/** The hanging frame exactly as in Our Story, with `children` on the mat and the caption below. */
function Frame({ children, caption, matStyle }: { children: ReactNode; caption: string; matStyle?: CSSProperties }) {
  return (
    <div className="gframe" style={{ "--hang": "70px" } as CSSProperties}>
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
              <div className="gframe__photo grid place-items-center" style={matStyle ?? { background: "radial-gradient(circle at 50% 45%, #fffaf0, #f1e4cf 70%)" }}>
                {children}
              </div>
              <figcaption className="gframe__caption">{caption}</figcaption>
            </figure>
          </div>
        </div>
      </div>
    </div>
  );
}

const OPTIONS: { name: string; note: string; art: ReactNode; mat?: CSSProperties }[] = [
  { name: "Today's", note: "The flat bead now on the site", art: <FlatEye /> },
  { name: "1 · Glass bead with tassel", note: "The same bead made glassy, hung on red silk with a gold loop and tassel", art: <GlassBead /> },
  { name: "2 · Hamsa hand", note: "Cobalt hand with gold filigree and an evil eye in the palm", art: <Hamsa /> },
  { name: "3 · Nazar hanging", note: "Evil-eye and gold beads strung on red silk, ending in a tassel", art: <BeadString /> },
  {
    name: "4 · Sunburst eye",
    note: "An almond eye set like a jewel in gold rays",
    art: <SunburstEye />,
    mat: { background: "radial-gradient(circle at 50% 45%, #fffdf6, #efe2c9 75%)" },
  },
  { name: "5 · Bead wreath", note: "A ring of small beads round one large bead", art: <BeadWreath /> },
];

/** The bead as it is on the site today, for comparison. */
function FlatEye() {
  return (
    <svg viewBox="0 0 64 64" className="w-[46%] drop-shadow-[0_8px_14px_rgba(20,40,110,0.35)]" aria-hidden="true">
      <circle cx="32" cy="32" r="30" fill="#1F4FB8" stroke="var(--gold-muted)" strokeWidth="2" />
      <circle cx="32" cy="32" r="19" fill="#FBF6EA" />
      <circle cx="32" cy="32" r="13" fill="#5FB4E8" />
      <circle cx="32" cy="32" r="7" fill="#14213D" />
      <ellipse cx="23" cy="19" rx="6" ry="3.5" fill="#fff" opacity="0.55" transform="rotate(-35 23 19)" />
    </svg>
  );
}

function Page() {
  return (
    <main className="min-h-svh bg-cover bg-fixed px-4 pb-16 pt-8" style={{ backgroundImage: `url(${assets.revealBg})` }}>
      <h1 className="text-center font-swash text-5xl text-maroon">No Nazar — options</h1>
      <p className="mt-2 text-center font-display text-lg text-maroon/70">The first frame of Our Story. Tell me the number you like.</p>
      <div className="mx-auto mt-8 grid max-w-6xl grid-cols-1 gap-x-8 gap-y-12 [--frame-w:min(78vw,270px)] sm:grid-cols-2 lg:grid-cols-3">
        {OPTIONS.map((o) => (
          <section key={o.name} className="flex flex-col items-center">
            <div className="gallery-rail mb-[-4px] h-2.5 w-full max-w-[340px] rounded-full" aria-hidden="true" />
            <Frame caption="No Nazar" matStyle={o.mat}>
              {o.art}
            </Frame>
            <h2 className="mt-5 font-display text-xl font-semibold text-maroon-deep">{o.name}</h2>
            <p className="max-w-[300px] text-center font-display text-base text-maroon/70">{o.note}</p>
          </section>
        ))}
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
