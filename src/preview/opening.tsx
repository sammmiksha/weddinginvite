// Preview of four ideas for the opening screen, inspired by the client's reference art. Not part of the
// invitation: open /preview/opening.html on the dev server. The two hands and the Shiv–Parvati scene in
// public/demo/ are cut from the reference (it carries the artist's watermark) and are placeholders only; the
// lotus, the floral border and the jaali background are drawn here.

import { StrictMode, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { assets, couple } from "../content";
import "../index.css";

const MAROON = "#6E1420";
const GOLD = "#C9A24A";
const IVORY = "#F6EFE2";
const EASE = "cubic-bezier(0.22,1,0.36,1)";

/** Calls each step's function after its delay (ms); cleared when the idea is replayed or switched. */
function useTimeline(steps: [number, () => void][]) {
  useEffect(() => {
    const ids = steps.map(([ms, run]) => window.setTimeout(run, ms));
    return () => ids.forEach(clearTimeout);
    // the steps are fixed for the life of the component (it is re-mounted to replay)
  }, []);
}

/* ---------------------------------------------------------------- the ivory stage: border, jaali, paper */

const BORDER_TILE = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20'><rect width='20' height='20' fill='#F3E9D8'/><ellipse cx='3.5' cy='10' rx='3' ry='1.2' fill='#5E8B57'/><ellipse cx='16.5' cy='10' rx='3' ry='1.2' fill='#5E8B57'/><circle cx='10' cy='10' r='3.8' fill='#B8332E'/><circle cx='10' cy='10' r='1.6' fill='#E8857A'/></svg>",
)}")`;

/** The Mughal-style jaali: an ogee lattice with a small flowering stem in each cell. */
function Jaali() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full opacity-60" aria-hidden="true">
      <defs>
        <pattern id="jaali" width="96" height="128" patternUnits="userSpaceOnUse">
          <path d="M48 0C20 22 20 42 48 64C76 86 76 106 48 128M48 0C76 22 76 42 48 64C20 86 20 106 48 128" fill="none" stroke="#C9D3BF" strokeWidth="1.2" />
          <g transform="translate(48 64)">
            <path d="M0 14V-6" stroke="#8FAE86" strokeWidth="1.2" />
            <ellipse cx="-5" cy="6" rx="5" ry="2" fill="#A9C29D" transform="rotate(-30 -5 6)" />
            <ellipse cx="5" cy="6" rx="5" ry="2" fill="#A9C29D" transform="rotate(30 5 6)" />
            <path d="M0 -6C-8 -10 -7 -18 0 -16C7 -18 8 -10 0 -6Z" fill="#EBB6C0" />
          </g>
          <g transform="translate(0 0)">
            <circle r="3" fill="#EBB6C0" />
          </g>
          <g transform="translate(96 0)">
            <circle r="3" fill="#EBB6C0" />
          </g>
          <g transform="translate(0 128)">
            <circle r="3" fill="#EBB6C0" />
          </g>
          <g transform="translate(96 128)">
            <circle r="3" fill="#EBB6C0" />
          </g>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#jaali)" />
    </svg>
  );
}

/** Ivory paper inside a band of small red flowers and a gold line, like the reference's frame. */
function IvoryStage({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <div className="relative h-svh w-full overflow-hidden" style={{ backgroundImage: BORDER_TILE }} onClick={onClick}>
      <div
        className="absolute inset-[14px] overflow-hidden sm:inset-[18px]"
        style={{
          background: `radial-gradient(ellipse at 50% 40%, #FBF7EE, ${IVORY} 60%, #EFE4CF)`,
          boxShadow: `0 0 0 2px ${GOLD}, inset 0 0 40px rgba(150,110,60,0.18)`,
        }}
      >
        <Jaali />
        {children}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- the lotus, drawn */

const petalD = (l: number, w: number) => `M0 0C${-w} ${-l * 0.35} ${-w * 0.7} ${-l * 0.82} 0 ${-l}C${w * 0.7} ${-l * 0.82} ${w} ${-l * 0.35} 0 0Z`;
/** Back to front: open angle, length, width, colour. */
const LOTUS_PETALS = [
  { deg: -78, l: 50, w: 15, fill: "#E58AAE" },
  { deg: 78, l: 50, w: 15, fill: "#E58AAE" },
  { deg: -52, l: 56, w: 17, fill: "#EC9DBC" },
  { deg: 52, l: 56, w: 17, fill: "#EC9DBC" },
  { deg: -26, l: 62, w: 19, fill: "#F3B3CB" },
  { deg: 26, l: 62, w: 19, fill: "#F3B3CB" },
  { deg: 0, l: 66, w: 21, fill: "#F8C9DA" },
  { deg: -12, l: 46, w: 15, fill: "#FBD9E5" },
  { deg: 12, l: 46, w: 15, fill: "#FBD9E5" },
];

/** A pink lotus whose petals fan open when `open` turns true. */
function Lotus({ open, className, style }: { open: boolean; className?: string; style?: CSSProperties }) {
  return (
    <svg viewBox="-90 -80 180 100" className={className} style={style} aria-hidden="true">
      <defs>
        <linearGradient id="lotus-shade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.35" />
          <stop offset="1" stopColor="#B8406F" stopOpacity="0.35" />
        </linearGradient>
      </defs>
      <ellipse cx="0" cy="8" rx="70" ry="9" fill="#6E9A62" opacity={open ? 0.9 : 0} style={{ transition: "opacity 1s ease 0.4s" }} />
      {LOTUS_PETALS.map((p, i) => (
        <g
          key={i}
          style={{
            transform: open ? `rotate(${p.deg}deg)` : `rotate(${p.deg * 0.12}deg) scale(0.78)`,
            transformOrigin: "0px 0px",
            transition: `transform 1.5s ${EASE} ${i * 0.05}s`,
          }}
        >
          <path d={petalD(p.l, p.w)} fill={p.fill} stroke="#C9567F" strokeWidth="0.8" />
          <path d={petalD(p.l, p.w)} fill="url(#lotus-shade)" />
          <path d={`M0 0L0 ${-p.l * 0.85}`} stroke="#D86C95" strokeWidth="0.6" opacity="0.6" />
        </g>
      ))}
      <circle r="7" fill="#F4C545" stroke={GOLD} strokeWidth="1" opacity={open ? 1 : 0} style={{ transition: "opacity 0.8s ease 0.8s" }} />
    </svg>
  );
}

/** Pink petals flung out of a point and fluttering down. */
function PetalBurst({ x, y, show }: { x: string; y: string; show: boolean }) {
  if (!show) return null;
  return (
    <div className="pointer-events-none absolute z-30" style={{ left: x, top: y }} aria-hidden="true">
      {Array.from({ length: 22 }, (_, i) => {
        const a = (i / 22) * Math.PI * 2;
        const r = 70 + ((i * 37) % 90);
        return (
          <span
            key={i}
            className="preview-burst absolute block"
            style={
              {
                width: 9 + (i % 4) * 2,
                height: 7 + (i % 3) * 2,
                background: ["#F2C4C6", "#E7A9B1", "#F7DCD9", "#EC9DBC"][i % 4],
                borderRadius: "80% 10% 80% 10%",
                "--dx": `${Math.cos(a) * r}px`,
                "--dy": `${Math.sin(a) * r * 0.7}px`,
                animationDelay: `${(i % 5) * 0.03}s`,
              } as CSSProperties
            }
          />
        );
      })}
    </div>
  );
}

const Names = ({ show, delay = 0 }: { show: boolean; delay?: number }) => (
  <div
    className="text-center"
    style={{ opacity: show ? 1 : 0, transform: show ? "none" : "translateY(14px)", transition: `opacity 1.2s ease ${delay}s, transform 1.4s ${EASE} ${delay}s` }}
  >
    <p className="font-swash text-[clamp(2.6rem,12vw,4.2rem)] leading-[1.05]" style={{ color: MAROON }}>
      {couple.groom}
      <span className="mx-2 text-[0.6em]" style={{ color: GOLD }}>
        &amp;
      </span>
      {couple.bride}
    </p>
    <p className="eyebrow mt-2" style={{ color: "#8A6A3A" }}>
      14 – 16 February 2027
    </p>
  </div>
);

const TapHint = ({ show, text }: { show: boolean; text: string }) => (
  // the fade lives on the wrapper: the pulse animates the text's own opacity
  <div style={{ opacity: show ? 1 : 0, transition: "opacity 1s ease 0.6s" }}>
    <p className="eyebrow animate-pulse text-center [animation-duration:2.4s]" style={{ color: "#8A6A3A" }}>
      {text}
    </p>
  </div>
);

/** Where the real invitation would take over. */
function Opened({ show, onReplay }: { show: boolean; onReplay: () => void }) {
  return (
    <div
      className="absolute inset-0 z-40 flex flex-col items-center justify-center gap-4 text-center"
      style={{ background: IVORY, opacity: show ? 1 : 0, pointerEvents: show ? "auto" : "none", transition: "opacity 0.9s ease" }}
    >
      <p className="font-swash text-4xl" style={{ color: MAROON }}>
        …the invitation opens here
      </p>
      <button type="button" onClick={onReplay} className="eyebrow rounded-full border px-5 py-2.5" style={{ borderColor: GOLD, color: MAROON }}>
        Watch again
      </button>
    </div>
  );
}

/* ---------------------------------------------------------------- idea 1 (and 3): the lotus handover */

function LotusHandover({ blessing, onReplay }: { blessing: boolean; onReplay: () => void }) {
  const [phase, setPhase] = useState(0);
  const [tapped, setTapped] = useState(0);
  useTimeline([
    [250, () => setPhase(1)],
    [2300, () => setPhase(2)],
    [3000, () => setPhase(3)],
  ]);
  useEffect(() => {
    if (!tapped) return;
    const id = window.setTimeout(() => setTapped(2), blessing ? 5200 : 1100);
    return () => clearTimeout(id);
  }, [tapped, blessing]);

  const handsAway = phase >= 3;
  const blessingOn = blessing && tapped >= 1;
  return (
    <IvoryStage onClick={() => phase >= 3 && !tapped && setTapped(1)}>
      {/* Shiv's hand from the right, holding the lotus */}
      <img
        src="/demo/hand-shiva.png"
        alt=""
        className="pointer-events-none absolute right-[-2%] top-[17%] z-10 w-[70%] max-w-[480px] select-none"
        style={{
          transform: phase >= 1 ? (handsAway ? "translateX(30%)" : "none") : "translateX(115%)",
          opacity: handsAway ? (blessingOn ? 0 : 0.85) : 1,
          transition: `transform ${phase >= 3 ? 1.6 : 2}s ${EASE}, opacity 1s ease`,
        }}
      />
      {/* Parvati's mehendi hand from the left, reaching for it */}
      <img
        src="/demo/hand-parvati.png"
        alt=""
        className="pointer-events-none absolute left-[-2%] top-[29%] z-10 w-[64%] max-w-[440px] select-none"
        style={{
          transform: phase >= 1 ? (handsAway ? "translateX(-30%)" : "none") : "translateX(-115%)",
          opacity: handsAway ? (blessingOn ? 0 : 0.85) : 1,
          transition: `transform ${phase >= 3 ? 1.6 : 2}s ${EASE} ${phase >= 3 ? 0 : 0.25}s, opacity 1s ease`,
        }}
      />

      {/* the lotus is passed: a glow and petals where the hands meet, then it floats to the middle and opens */}
      <div
        className="pointer-events-none absolute z-20 h-40 w-40 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(255,226,160,0.85),transparent_65%)]"
        style={{ left: "46%", top: "26%", opacity: phase === 2 ? 1 : 0, transition: "opacity 0.6s ease" }}
      />
      <PetalBurst x="46%" y="26%" show={phase >= 2} />
      <div
        className="absolute z-20 cursor-pointer"
        style={{
          left: phase >= 3 ? "50%" : "46%",
          top: blessingOn ? "17%" : phase >= 3 ? "42%" : "26%",
          width: blessingOn ? "min(30vw,150px)" : "min(58vw,300px)",
          opacity: phase >= 2 ? 1 : 0,
          transform: `translate(-50%,-50%) scale(${tapped && !blessing ? 5 : 1})`,
          transition: `left 1.4s ${EASE}, top 1.4s ${EASE}, width 1.4s ${EASE}, opacity 0.6s ease, transform 1.1s ease-in`,
        }}
      >
        <Lotus open={phase >= 3} className="w-full" />
      </div>

      <div className="absolute inset-x-0 z-20 flex flex-col items-center gap-5 px-6" style={{ top: blessingOn ? "24%" : "54%", transition: `top 1.4s ${EASE}` }}>
        <Names show={phase >= 3 && !(tapped && !blessing)} delay={0.5} />
        <TapHint show={phase >= 3 && !tapped} text="Tap the lotus to open" />
      </div>

      {/* idea 3: Shiv–Parvati rise from the foot of the page with the blessing */}
      {blessing && (
        <>
          <p
            className="absolute inset-x-0 top-[41%] z-20 text-center font-display text-xl italic"
            style={{ color: "#8A6A3A", opacity: blessingOn ? 1 : 0, transition: "opacity 1.2s ease 1.4s" }}
          >
            With the blessings of Shiv – Parvati
          </p>
          <img
            src="/demo/scene.png"
            alt=""
            className="pointer-events-none absolute bottom-0 left-1/2 z-10 w-[112%] max-w-[640px] select-none mix-blend-multiply"
            style={{
              transform: `translate(-50%, ${blessingOn ? "0" : "105%"})`,
              transition: `transform 2.2s ${EASE} 0.6s`,
              maskImage: "linear-gradient(to top, #000 78%, transparent)",
              WebkitMaskImage: "linear-gradient(to top, #000 78%, transparent)",
            }}
          />
        </>
      )}

      <Opened show={tapped === 2} onReplay={onReplay} />
    </IvoryStage>
  );
}

/* ---------------------------------------------------------------- idea 2: the envelope, with a lotus seal and the hands */

const SEAL_BOX: CSSProperties = { left: "36.89%", top: "49.39%", width: "25.43%" };
const layer = "pointer-events-none absolute inset-0 h-full w-full select-none";

function LotusSeal() {
  return (
    <div className="grid aspect-square w-full place-items-center rounded-full shadow-[0_4px_8px_rgba(30,4,6,0.45)]" style={{ background: `radial-gradient(circle at 35% 30%, #F8E7AE, ${GOLD} 55%, #9C7428)` }}>
      <Lotus open className="w-[78%] translate-y-[8%]" />
    </div>
  );
}

/** The name card as it sits in the envelope for idea 5: Shiv ji's hand at the top, the names, Parvati ji's hand below. */
function HandCardMini() {
  return (
    <div className="@container relative h-full overflow-hidden border border-gold/70">
      <img src="/demo/hand-shiva.png" alt="" className="absolute right-[-4%] top-[5%] w-[64%] select-none" />
      <p className="absolute inset-x-0 top-[36%] text-center font-swash text-[11cqw] leading-[1.05] text-maroon-deep">
        {couple.groom} <span className="text-[0.6em] text-gold-deep">&amp;</span> {couple.bride}
      </p>
      <p className="absolute inset-x-0 top-[51%] text-center font-display text-[4.2cqw] uppercase tracking-[0.2em] text-[#8A6A3A]">14 – 16 Feb 2027</p>
      <img src="/demo/hand-parvati.png" alt="" className="absolute left-[-4%] top-[64%] w-[60%] select-none" />
    </div>
  );
}

/**
 * Idea 5, after the card has come forward to fill the screen: the same card, full size. Shiv ji's hand slides in at
 * the top holding the lotus, the names sit in the middle, Parvati ji's hand reaches up from below, and a glow and a
 * burst of petals open round the names once both hands are in.
 */
function NamePage({ show, onDone }: { show: boolean; onDone: () => void }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (!show) return;
    const ids = [window.setTimeout(() => setPhase(1), 150), window.setTimeout(() => setPhase(2), 1900), window.setTimeout(() => setPhase(3), 2500)];
    return () => ids.forEach(clearTimeout);
  }, [show]);
  return (
    <div
      className="absolute inset-0 z-30 overflow-hidden"
      style={{ background: `radial-gradient(ellipse at 50% 40%, #FBF7EE, ${IVORY} 60%, #EFE4CF)`, opacity: show ? 1 : 0, pointerEvents: show ? "auto" : "none", transition: "opacity 0.7s ease" }}
      onClick={() => phase >= 3 && onDone()}
    >
      <Jaali />
      <img src={assets.decor.ganesh} alt="" className="absolute left-1/2 top-[8%] h-[7%] -translate-x-1/2" />
      <img
        src="/demo/hand-shiva.png"
        alt=""
        className="pointer-events-none absolute right-[-2%] top-[17%] w-[72%] max-w-[480px] select-none"
        style={{ transform: phase >= 1 ? "none" : "translateX(60%)", opacity: phase >= 1 ? 1 : 0, transition: `transform 1.7s ${EASE}, opacity 0.8s ease` }}
      />
      <div
        className="pointer-events-none absolute h-56 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(ellipse,rgba(255,226,160,0.75),transparent_65%)]"
        style={{ left: "50%", top: "47%", opacity: phase === 2 ? 1 : 0, transition: "opacity 0.6s ease" }}
      />
      <PetalBurst x="50%" y="47%" show={phase >= 2} />
      <div className="absolute inset-x-0 top-[40%] flex flex-col items-center px-6">
        <Names show={show} delay={0.3} />
      </div>
      <img
        src="/demo/hand-parvati.png"
        alt=""
        className="pointer-events-none absolute left-[-2%] top-[60%] w-[66%] max-w-[440px] select-none"
        style={{ transform: phase >= 1 ? "none" : "translateX(-60%)", opacity: phase >= 1 ? 1 : 0, transition: `transform 1.7s ${EASE} 0.2s, opacity 0.8s ease 0.2s` }}
      />
      <div className="absolute inset-x-0 bottom-[7%]">
        <TapHint show={phase >= 3} text="Tap to continue" />
      </div>
    </div>
  );
}

function EnvelopeWithHands({ handsOnCard, onReplay }: { handsOnCard: boolean; onReplay: () => void }) {
  const { layers } = assets.cover;
  const [shown, setShown] = useState(false);
  const [opening, setOpening] = useState(false);
  const [cardFull, setCardFull] = useState(false);
  const [done, setDone] = useState(false);
  useTimeline([[200, () => setShown(true)]]);
  // idea 2: the hands arrive first and open it; idea 5: it opens straight away and the hands are on the card
  const OPEN_DELAY = handsOnCard ? 0.3 : 1.1;
  useEffect(() => {
    if (!opening) return;
    const id = window.setTimeout(() => (handsOnCard ? setCardFull(true) : setDone(true)), (OPEN_DELAY + (handsOnCard ? 2.9 : 3.2)) * 1000);
    return () => clearTimeout(id);
  }, [opening, handsOnCard, OPEN_DELAY]);
  const sink: CSSProperties = opening ? { opacity: 0, translate: "0 30%", transition: `opacity 0.6s ease ${OPEN_DELAY + 2}s, translate 0.8s cubic-bezier(0.7,0,0.84,0) ${OPEN_DELAY + 2}s` } : {};

  return (
    <IvoryStage>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-[3vh] px-6" style={{ opacity: shown ? 1 : 0, transition: "opacity 1.2s ease" }}>
        <p className="font-swash text-[clamp(2.6rem,11vw,4rem)] leading-none" style={{ color: MAROON, opacity: opening ? 0 : 1, transition: "opacity 0.6s ease" }}>
          You are invited
        </p>
        <button type="button" onClick={() => setOpening(true)} disabled={opening} className="relative aspect-[881/907] w-[min(66vw,320px)] cursor-pointer" aria-label="Open the invitation">
          <img src={layers.back} alt="" className={`${layer} drop-shadow-[0_24px_36px_rgba(80,30,20,0.35)]`} style={sink} />
          <div
            className="absolute inset-x-[8%] top-[7%] z-[3] h-[80%] rounded-[3px] bg-cream p-[5%] shadow-[0_-6px_18px_rgba(40,4,8,0.25)]"
            style={{ animation: opening ? `envelope-card 3s linear ${OPEN_DELAY}s both` : "none" }}
          >
            {handsOnCard ? (
              <HandCardMini />
            ) : (
              <div className="@container flex h-full flex-col items-center justify-center gap-[4%] border border-gold/70 text-center">
                <img src={assets.decor.ganesh} alt="" className="h-[17%] w-auto" />
                <p className="font-swash text-[14cqw] leading-[1.02] text-maroon-deep">
                  <span className="block">{couple.groom}</span>
                  <span className="block text-[0.55em] text-gold-deep">&amp;</span>
                  <span className="block">{couple.bride}</span>
                </p>
              </div>
            )}
          </div>
          <img src={layers.pocket} alt="" className={`${layer} z-[4]`} style={sink} />
          <div className="pointer-events-none absolute inset-0 z-[5]" style={{ ...sink, perspective: "1100px", animation: opening ? `envelope-flap-behind 0.9s step-end ${OPEN_DELAY}s both` : "none" }}>
            <div className="absolute inset-0 [transform-style:preserve-3d]" style={{ transformOrigin: "50% 1.54%", animation: opening ? `envelope-flap 0.9s linear ${OPEN_DELAY}s both` : "none" }}>
              <img src={layers.flap} alt="" className={`${layer} [backface-visibility:hidden]`} />
              <img src={layers.flapBack} alt="" className={`${layer} [backface-visibility:hidden] [transform:rotateY(180deg)]`} />
            </div>
          </div>
          <div
            className="absolute z-[6]"
            style={{
              ...SEAL_BOX,
              opacity: opening ? 0 : 1,
              transform: opening ? "translateY(-40%) scale(1.3)" : "none",
              transition: `transform 0.5s ${EASE} ${OPEN_DELAY - 0.3}s, opacity 0.4s ease ${OPEN_DELAY - 0.2}s`,
            }}
          >
            <LotusSeal />
          </div>
          {/* idea 2: the two hands come in to either side and open it together */}
          {!handsOnCard && (
            <>
              <img
                src="/demo/hand-shiva.png"
                alt=""
                className="pointer-events-none absolute left-[78%] top-[52%] z-[7] w-[72%] max-w-none select-none"
                style={{ transform: opening ? "none" : "translateX(120vw)", opacity: opening ? 1 : 0, transition: `transform 1.1s ${EASE}, opacity 0.3s ease` }}
              />
              <img
                src="/demo/hand-parvati.png"
                alt=""
                className="pointer-events-none absolute right-[80%] top-[62%] z-[7] w-[70%] max-w-none select-none"
                style={{ transform: opening ? "none" : "translateX(-120vw)", opacity: opening ? 1 : 0, transition: `transform 1.1s ${EASE} 0.1s, opacity 0.3s ease` }}
              />
            </>
          )}
        </button>
        <TapHint show={!opening} text="Tap the lotus to open" />
      </div>
      {handsOnCard && <NamePage show={cardFull} onDone={() => setDone(true)} />}
      <Opened show={done} onReplay={onReplay} />
    </IvoryStage>
  );
}

/* ---------------------------------------------------------------- idea 4: today's opening, in the ivory dress */

function DecorOnly() {
  const [shown, setShown] = useState(false);
  useTimeline([[150, () => setShown(true)]]);
  const rise = (d: number): CSSProperties => ({ opacity: shown ? 1 : 0, transform: shown ? "none" : "translateY(16px)", transition: `opacity 1s ease ${d}s, transform 1.2s ${EASE} ${d}s` });
  return (
    <IvoryStage>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-[2.4vh] px-6 text-center">
        <p className="font-swash text-[clamp(2.8rem,12vw,4.4rem)] leading-none" style={{ ...rise(0.1), color: MAROON }}>
          You are invited
        </p>
        <div className="flex items-center gap-3" style={rise(0.3)}>
          <span className="h-px w-14" style={{ background: GOLD }} />
          <Lotus open className="w-14" />
          <span className="h-px w-14" style={{ background: GOLD }} />
        </div>
        <p className="eyebrow" style={{ ...rise(0.45), color: "#8A6A3A" }}>
          To the wedding of
        </p>
        <p className="font-display text-[clamp(1.5rem,6.4vw,2.2rem)] uppercase tracking-[0.18em]" style={{ ...rise(0.55), color: MAROON }}>
          {couple.groom} &amp; {couple.bride}
        </p>
        <div className="relative mt-2 w-[min(62vw,300px)]" style={rise(0.7)}>
          <img src={assets.cover.envelope} alt="" className="w-full drop-shadow-[0_24px_36px_rgba(80,30,20,0.35)]" />
          <div className="absolute" style={SEAL_BOX}>
            <LotusSeal />
          </div>
        </div>
        <TapHint show={shown} text="Tap the lotus to open" />
      </div>
    </IvoryStage>
  );
}

/* ---------------------------------------------------------------- the switcher */

const IDEAS = ["1 · Lotus handover", "2 · Envelope + hands", "3 · Blessing reveal", "4 · Decoration only", "5 · Hands on the name card"];

function Preview() {
  const [idea, setIdea] = useState(0);
  const [run, setRun] = useState(0);
  const replay = () => setRun((r) => r + 1);
  return (
    <main className="relative">
      <style>{`
        .preview-burst { animation: preview-burst 2.6s cubic-bezier(0.2,0.7,0.3,1) both; }
        @keyframes preview-burst {
          0% { transform: translate(0,0) rotate(0deg); opacity: 0; }
          8% { opacity: 1; }
          45% { transform: translate(var(--dx), var(--dy)) rotate(160deg); opacity: 1; }
          100% { transform: translate(calc(var(--dx) * 1.2), calc(var(--dy) + 260px)) rotate(420deg); opacity: 0; }
        }
      `}</style>
      <nav className="fixed inset-x-2 top-2 z-50 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-white/80 p-1.5 shadow-md backdrop-blur">
        {IDEAS.map((label, i) => (
          <button
            key={label}
            type="button"
            onClick={() => {
              setIdea(i);
              replay();
            }}
            className="rounded-full px-3 py-1.5 font-display text-sm font-semibold"
            style={idea === i ? { background: MAROON, color: IVORY } : { color: MAROON }}
          >
            {label}
          </button>
        ))}
        <button type="button" onClick={replay} className="rounded-full border px-3 py-1.5 font-display text-sm" style={{ borderColor: GOLD, color: MAROON }}>
          ↻ Replay
        </button>
      </nav>
      <div key={`${idea}-${run}`}>
        {idea === 0 && <LotusHandover blessing={false} onReplay={replay} />}
        {idea === 1 && <EnvelopeWithHands handsOnCard={false} onReplay={replay} />}
        {idea === 2 && <LotusHandover blessing onReplay={replay} />}
        {idea === 3 && <DecorOnly />}
        {idea === 4 && <EnvelopeWithHands handsOnCard onReplay={replay} />}
      </div>
      <p className="pointer-events-none fixed inset-x-0 bottom-1 z-50 text-center font-display text-[11px] text-black/45">
        Preview only · the hands and the Shiv–Parvati art are placeholders cut from the reference
      </p>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Preview />
  </StrictMode>,
);
