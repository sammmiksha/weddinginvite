import { useLayoutEffect, useRef, useState } from "react";
import type { Person, SideContent } from "../content";
import { ramp, useReducedMotion, useScrollProgress } from "../useScrollProgress";

/** Extra scroll distance (svh) the section is pinned for; the scroll is fully open well within it. */
const TRAVEL_SVH = 70;
/** Share of that distance over which it unrolls; the rest lets the guest read before the page moves on. */
const OPEN_TO = 0.6;
/** Roller diameters (px): the top rod, and the bottom roll when closed / when fully unwound. */
const TOP_ROD = 26;
const ROLL_CLOSED = 46;
const ROLL_OPEN = 30;

/** Wine-red silk paper: fine vertical weave, a slow sheen across the middle, darker at the edges. */
const PAPER = [
  "repeating-linear-gradient(90deg,rgba(255,220,200,0.035) 0 1px,transparent 1px 4px)",
  `url("data:image/svg+xml,${encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.1 0 0 0 0 0.02 0 0 0 0 0.03 0 0 0 0.22 0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>",
  )}")`,
  "radial-gradient(ellipse at 50% 38%,#7A1E2C 0%,#661624 55%,#4A0E18 100%)",
].join(",");

/** Gold side border: a fine line with a column of small four-petal florets and dots. */
const BORDER = `url("data:image/svg+xml,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='16' height='26'>" +
    "<g fill='#D9B262'><path d='M8 6.5C9 8.6 9.6 9.2 11.5 10C9.6 10.8 9 11.4 8 13.5C7 11.4 6.4 10.8 4.5 10C6.4 9.2 7 8.6 8 6.5Z'/>" +
    "<circle cx='8' cy='20' r='1.1'/><circle cx='8' cy='1' r='0.8'/></g></svg>",
)}")`;

/** Polished gold, lit from above, for collars and caps. */
const GOLD_CYL = "linear-gradient(180deg,#5E4012 0%,#A57A2E 18%,#F3D990 40%,#E6BF68 55%,#A57A2E 80%,#4E340D 100%)";

/** A polished maroon cylinder with gold collars and domed gold end caps. */
function Roller({ diameter, top }: { diameter: number; top: number }) {
  const cap = (side: "left" | "right") => (
    <span
      aria-hidden="true"
      className="absolute top-1/2 flex -translate-y-1/2 items-center"
      style={{ [side]: -Math.round(diameter * 0.75), flexDirection: side === "left" ? "row" : "row-reverse" }}
    >
      {/* domed finial, neck, flared collar */}
      <span
        className="block rounded-full"
        style={{
          width: diameter * 0.42,
          height: diameter * 0.62,
          background: "radial-gradient(ellipse at 40% 30%,#FFF1C4,#E6BF68 35%,#A57A2E 70%,#5E4012)",
        }}
      />
      <span className="block" style={{ width: diameter * 0.12, height: diameter * 0.4, background: GOLD_CYL }} />
      <span className="block rounded-[4px]" style={{ width: diameter * 0.26, height: diameter * 1.14, background: GOLD_CYL }} />
    </span>
  );
  return (
    <div
      className="pointer-events-none absolute inset-x-[-6px] z-20 -translate-y-1/2"
      style={{ top, height: diameter, filter: "drop-shadow(0 6px 8px rgba(30,5,8,0.45))" }}
    >
      <div
        className="relative h-full rounded-[999px]"
        style={{
          background:
            "linear-gradient(90deg,#C99A45 0 10px,#7A5420 10px 12px,transparent 12px calc(100% - 12px),#7A5420 calc(100% - 12px) calc(100% - 10px),#C99A45 calc(100% - 10px)),linear-gradient(180deg,#2E070C 0%,#6A1A26 16%,#B5505E 36%,#C9707C 44%,#8E2B3A 62%,#5A121D 84%,#2A060A 100%)",
        }}
      >
        {cap("left")}
        {cap("right")}
      </div>
    </div>
  );
}

/** Gold scrolls either side of a small blush lotus: the separator from the reference invitation. */
function LotusDivider({ className = "" }: { className?: string }) {
  const scroll = (
    <g fill="none" stroke="url(#iv-gold)" strokeWidth="1.5" strokeLinecap="round">
      <path d="M-14 0C-30 -10 -48 -10 -62 -2C-72 4 -84 3 -88 -4C-84 -11 -74 -10 -71 -4" />
      <path d="M-40 -6C-46 -16 -58 -18 -64 -12M-40 6C-46 15 -58 16 -63 10" />
      <path d="M-62 -2C-68 8 -82 12 -96 6" />
      <path d="M-100 0L-104 -3.4L-108 0L-104 3.4Z" fill="url(#iv-gold)" stroke="none" />
      <circle cx="-48" cy="-12" r="1.6" fill="url(#iv-gold)" stroke="none" />
      <circle cx="-48" cy="12" r="1.6" fill="url(#iv-gold)" stroke="none" />
    </g>
  );
  return (
    <svg viewBox="-112 -22 224 36" className={`mx-auto block h-7 w-48 sm:h-8 sm:w-56 ${className}`} aria-hidden="true">
      <defs>
        <linearGradient id="iv-gold" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#F6DE9A" />
          <stop offset="0.5" stopColor="#D2A650" />
          <stop offset="1" stopColor="#9C7228" />
        </linearGradient>
        <linearGradient id="iv-petal" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#F7D3D3" />
          <stop offset="1" stopColor="#D98A98" />
        </linearGradient>
      </defs>
      {scroll}
      <g transform="scale(-1 1)">{scroll}</g>
      {/* lotus */}
      <g stroke="#B9874A" strokeWidth="0.6">
        <path d="M0 6C-10 4 -18 -2 -20 -8C-12 -8 -5 -4 0 2Z" fill="url(#iv-petal)" />
        <path d="M0 6C10 4 18 -2 20 -8C12 -8 5 -4 0 2Z" fill="url(#iv-petal)" />
        <path d="M0 6C-7 2 -10 -6 -8 -14C-3 -11 0 -5 0 2Z" fill="url(#iv-petal)" />
        <path d="M0 6C7 2 10 -6 8 -14C3 -11 0 -5 0 2Z" fill="url(#iv-petal)" />
        <path d="M0 4C-3 -2 -3 -10 0 -18C3 -10 3 -2 0 4Z" fill="url(#iv-petal)" />
      </g>
      <path d="M-12 8H12" stroke="url(#iv-gold)" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function Parentage({ person }: { person: Person }) {
  return person.parentage.map((p) => (
    <p key={p.relation} className="font-display text-[0.95rem] italic leading-snug text-[#E8CF9E]/90 sm:text-lg">
      ({p.relation} <span className="whitespace-nowrap">{p.first}</span> &{" "}
      <span className="whitespace-nowrap">{p.second})</span>
    </p>
  ));
}

/**
 * The invitation as a royal wine-red scroll between maroon rollers with gold caps. A short scroll unrolls
 * it (the bottom roller travels down, the paper unwinding behind it); once open the whole invitation is
 * readable at once, and scrolling back up rolls it closed. Driven by scroll position only.
 */
export function InvitationScroll({ side }: { side: SideContent }) {
  const sectionRef = useRef<HTMLElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const progress = useScrollProgress(sectionRef);
  const [paperH, setPaperH] = useState(0);
  const [fit, setFit] = useState(1);

  // measure the open letter, and scale the whole scroll down if it would not fit on screen
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) return;
    const measure = () => {
      const h = content.offsetHeight;
      setPaperH(h);
      const room = window.innerHeight - 140; // a little air above, the bottom navigation below
      setFit(Math.min(1, room / (h + TOP_ROD / 2 + ROLL_OPEN)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(content);
    window.addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [side]);

  const open = reduced ? 1 : ramp(progress, 0, OPEN_TO);
  const shown = open * paperH;
  const roll = ROLL_CLOSED + (ROLL_OPEN - ROLL_CLOSED) * open;
  const tie = reduced ? 0 : 1 - ramp(progress, 0, 0.08);
  const hint = 1 - ramp(progress, 0, 0.1);

  return (
    <section
      ref={sectionRef}
      aria-label="Wedding invitation"
      className="relative w-full"
      style={{ height: reduced ? "auto" : `calc(100svh + ${TRAVEL_SVH}svh)` }}
    >
      <div className={reduced ? "py-10" : "sticky top-0 flex h-svh flex-col items-center justify-center overflow-hidden pb-20"}>
        {/* the scroll, scaled to fit; its box is the open size, and the rolled scroll is shifted so it always
            sits centred: closed it's a single roll mid-screen, and the rollers part up and down from there */}
        <div className="relative w-[min(78vw,540px)] [perspective:1400px]" style={{ height: (paperH + TOP_ROD / 2 + ROLL_OPEN) * fit }}>
          <div
            className="relative origin-top"
            style={{
              transform: `translateY(${((paperH - shown) / 2) * fit}px) scale(${fit}) rotateX(${(1 - open) * 10}deg)`,
              transformStyle: "preserve-3d",
            }}
          >
            <p
              className="eyebrow absolute inset-x-0 -top-14 text-center text-maroon/70"
              style={{ opacity: hint }}
              aria-hidden={hint < 0.5}
            >
              Scroll to unveil the invitation
            </p>
            {/* soft shadow cast on the page, travelling with the bottom roller */}
            <div
              aria-hidden="true"
              className="absolute inset-x-4 rounded-[50%] bg-[radial-gradient(ellipse,rgba(50,10,15,0.35),transparent_70%)] blur-md"
              style={{ top: TOP_ROD / 2 + shown + roll / 2, height: 30 }}
            />

            {/* the paper: its height is the unrolled length; the full letter is clipped to it */}
            <div className="relative overflow-hidden" style={{ marginTop: TOP_ROD / 2, height: shown }}>
              <div
                ref={contentRef}
                className="relative flex flex-col items-center gap-1 px-10 pb-12 pt-10 text-center sm:px-16 sm:pb-14 sm:pt-12"
                style={{
                  backgroundColor: "#5E1422",
                  backgroundImage: PAPER,
                  boxShadow: "inset 14px 0 22px -16px rgba(0,0,0,0.6), inset -14px 0 22px -16px rgba(0,0,0,0.6)",
                }}
              >
                {/* gold borders down both sides: an outer line, a column of florets, an inner hairline */}
                {(["left", "right"] as const).map((edge) => (
                  <div key={edge} aria-hidden="true" className="pointer-events-none absolute inset-y-0" style={{ [edge]: 8, width: 18 }}>
                    <div className="absolute inset-y-0 left-0 w-px bg-[#D9B262]/80" />
                    <div className="absolute inset-y-0 right-0 w-px bg-[#D9B262]/45" />
                    <div className="absolute inset-y-0 left-px right-px" style={{ backgroundImage: BORDER, backgroundRepeat: "repeat-y", backgroundPosition: "center top" }} />
                  </div>
                ))}

                <LotusDivider className="mb-3" />
                <p className="font-display text-[1.05rem] leading-relaxed text-[#F3E2BC] sm:text-xl">{side.blessing}</p>
                <p className="mt-1 font-display text-[0.98rem] leading-relaxed text-[#E8CF9E] sm:text-lg">{side.invite}</p>

                <p className="mt-3 px-2 pb-1 font-swash text-[3.4rem] leading-[1.2] text-name sm:text-[4.2rem]">{side.first.name}</p>
                <Parentage person={side.first} />

                <p className="my-1.5 font-display text-xl italic text-[#F3E2BC] sm:text-2xl">with</p>

                <p className="px-2 pb-1 font-swash text-[3.4rem] leading-[1.2] text-name sm:text-[4.2rem]">{side.second.name}</p>
                <Parentage person={side.second} />

                <LotusDivider className="mt-4" />
              </div>
              {/* the paper turning under the top roller and curving into the roll below */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-6 bg-gradient-to-b from-black/45 to-transparent" />
              <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/50 to-transparent" />
            </div>

            <Roller diameter={TOP_ROD} top={TOP_ROD / 2} />
            <Roller diameter={roll} top={TOP_ROD / 2 + shown} />

            {/* gold silk tie with a wax seal, holding the closed scroll; it slips away as the scroll opens */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 z-30"
              style={{
                top: TOP_ROD / 2 - (ROLL_CLOSED + 18) / 2,
                opacity: tie,
                transform: `translateX(-50%) translateY(${(1 - tie) * 24}px) scale(${0.92 + tie * 0.08})`,
              }}
            >
              <span className="block w-6 rounded-[3px]" style={{ height: ROLL_CLOSED + 18, background: "linear-gradient(90deg,#9C7228,#F3D990 45%,#C99A45 70%,#7A5420)" }} />
              <span
                className="absolute left-1/2 top-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-display text-lg font-semibold text-[#F3D990]"
                style={{ background: "radial-gradient(circle at 35% 30%,#B5384A,#7A1A28 55%,#4A0C14)", boxShadow: "0 3px 8px rgba(30,5,8,0.5), inset 0 0 0 3px rgba(40,5,10,0.35)" }}
              >
                K
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
