import { useRef } from "react";
import { assets, couple, dateReveal, eventDays, hashtag, sides, type RsvpContact } from "../content";
import { AddAllToCalendar } from "./Events";
import { useInView } from "./Motion";

const EASE = "cubic-bezier(0.22,1,0.36,1)";

/** Topographic contour rings for the panel's ground: a few low hills, each ringed by gently wobbling lines. */
const CONTOURS = (() => {
  const hills: [number, number, number][] = [
    [170, 210, 7],
    [830, 150, 6],
    [560, 660, 8],
    [70, 780, 5],
    [980, 720, 6],
  ];
  const paths: string[] = [];
  hills.forEach(([cx, cy, rings], h) => {
    for (let k = 1; k <= rings; k++) {
      const r = k * 40;
      const pts: string[] = [];
      for (let i = 0; i < 56; i++) {
        const a = (i / 56) * Math.PI * 2;
        const rr = r * (1 + 0.18 * Math.sin(3 * a + h + k * 0.35) + 0.09 * Math.sin(5 * a + h * 2.1));
        pts.push(`${(cx + Math.cos(a) * rr * 1.3).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)}`);
      }
      paths.push(`M${pts.join("L")}Z`);
    }
  });
  return paths;
})();

/** Every function of the three days, for the ribbon running behind the couple. */
const FUNCTIONS = eventDays.flatMap((d) => d.events.map((e) => e.title));

/** One family's RSVP contacts: tap a name or number to call. */
function RsvpColumn({ title, label, contacts, style }: { title: string; label: string; contacts: RsvpContact[]; style: React.CSSProperties }) {
  return (
    <div style={style}>
      <p className="eyebrow text-cream/55">
        <span className="hidden sm:inline">RSVP · </span>
        {title}
      </p>
      <p className="mb-1.5 font-display text-[0.8rem] italic text-gold-light/80 sm:mb-3 sm:text-base">{label}</p>
      <ul className="space-y-1 sm:space-y-2.5">
        {contacts.map((c) => (
          <li key={c.phone}>
            {/* the touch area reaches 2px into the gaps above and below without moving the layout */}
            <a href={`tel:+91${c.phone}`} className="group relative block before:absolute before:inset-x-0 before:-inset-y-[2px] before:content-['']">
              <span className="block font-display text-[clamp(0.74rem,3.4vw,0.82rem)] font-bold uppercase leading-[1.15] tracking-[0.01em] text-cream transition-colors group-hover:text-gold-light sm:text-[1.35rem] sm:leading-tight sm:tracking-normal">
                {c.name}
              </span>
              <span className="block font-display text-[0.78rem] leading-[1.25] tracking-[0.06em] tabular-nums lining-nums text-gold-light sm:text-base sm:leading-normal sm:tracking-[0.08em]">
                {c.phone.slice(0, 5)} {c.phone.slice(5)}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The closing page: a full-screen deep maroon panel ringed with faint gold contours. The couple's wordmark sits
 * top left, a two-tone headline rises in with their names signed across it in script, and the couple themselves
 * rise from the lower edge in front of it, the three days' functions drifting past behind them. Both families'
 * RSVP contacts stand either side, groom's left and bride's right, whichever side the guest came in by.
 */
export function Finale() {
  const ref = useRef<HTMLElement>(null);
  const on = useInView(ref, 0.25);
  const rise = (delay: number, y = 28) => ({
    opacity: on ? 1 : 0,
    transform: on ? "none" : `translateY(${y}px)`,
    transition: `opacity 0.9s ease ${delay}s, transform 1.1s ${EASE} ${delay}s`,
  });
  const [days, month, year] = dateReveal.map((d) => d.value);

  return (
    <section
      id="finale"
      ref={ref}
      className="palette-classic relative z-10 flex h-svh min-h-[640px] w-full flex-col overflow-hidden bg-[radial-gradient(ellipse_at_50%_70%,#4A0E18_0%,#300810_55%,#22050B_100%)] text-cream"
    >
      <svg viewBox="0 0 1000 900" preserveAspectRatio="xMidYMid slice" className="pointer-events-none absolute inset-0 h-full w-full text-gold/[0.09]" aria-hidden="true">
        {CONTOURS.map((d, i) => (
          <path key={i} d={d} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-2 rounded-[28px] border border-gold/25 sm:inset-3" aria-hidden="true" />

      {/* wordmark and the dates; the right edge stays clear of the music button */}
      <div className="relative z-30 flex items-start justify-between p-5 pr-20 sm:p-8 sm:pr-24" style={rise(0.05, 12)}>
        <p className="font-display uppercase leading-[0.86] text-cream">
          <span className="block text-[1.55rem] font-light tracking-[0.08em] sm:text-[2rem]">{couple.groom}</span>
          <span className="block text-[1.55rem] font-bold tracking-[0.02em] sm:text-[2rem]">{couple.bride}</span>
        </p>
        <p className="eyebrow pt-1 text-right text-gold-light">
          {days} {month} {year}
        </p>
      </div>

      {/* headline with the couple's names signed across it */}
      <div className="relative z-10 mx-auto mt-[3vh] w-full max-w-4xl px-4 text-center sm:mt-[1vh]">
        <p
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[-0.85em] z-20 -translate-x-[42%] -rotate-[8deg] whitespace-nowrap font-swash text-[clamp(1.9rem,8vw,5.4rem)] leading-none text-gold-light [filter:drop-shadow(0_3px_8px_rgba(0,0,0,0.5))]"
          style={{
            clipPath: on ? "inset(-20% -5% -20% 0)" : "inset(-20% 100% -20% 0)",
            transition: "clip-path 2.2s cubic-bezier(0.45,0,0.2,1) 0.9s",
          }}
        >
          {couple.groom} &amp; {couple.bride}
        </p>
        <h2 className="font-display uppercase leading-[0.92] tracking-[-0.01em] text-[clamp(1.9rem,8.4vw,5.8rem)]">
          <span className="block whitespace-nowrap" style={rise(0.2)}>
            <span className="font-bold text-cream">Always </span>
            <span className="font-light text-gold-light">&amp; Forever</span>
          </span>
          <span className="block whitespace-nowrap" style={rise(0.38)}>
            <span className="font-bold text-cream">Starts </span>
            <span className="font-light text-gold-light">Here</span>
            <span className="font-bold text-gold-light">.</span>
          </span>
        </h2>
      </div>

      {/* RSVP: groom's family left, bride's family right; beside the couple on wide screens, above them on phones */}
      <div className="relative z-30 mt-3 grid grid-cols-2 gap-x-2 gap-y-3 px-4 text-center sm:absolute sm:inset-x-0 sm:top-[54%] sm:mt-0 sm:-translate-y-1/2 sm:grid-cols-[1fr_minmax(0,1.5fr)_1fr] sm:gap-3 sm:px-10">
        {/* phones: one shared heading; wide screens carry "RSVP ·" in each column's title */}
        <p className="eyebrow col-span-2 -mb-1 text-gold-light sm:hidden" style={rise(0.55, 12)}>
          RSVP
        </p>
        <RsvpColumn title="Groom’s side" label={sides.ladke.label} contacts={sides.ladke.rsvp} style={rise(0.6, 20)} />
        <div className="hidden sm:block" />
        <RsvpColumn title="Bride’s side" label={sides.ladki.label} contacts={sides.ladki.rsvp} style={rise(0.7, 20)} />
      </div>

      {/* the three days' functions, running behind the couple */}
      <div className="pointer-events-none absolute inset-x-0 bottom-[19%] z-10 overflow-hidden sm:bottom-[17%]" aria-hidden="true">
        <div className="flex w-max animate-[finale-marquee_38s_linear_infinite] items-center">
          {[0, 1].map((copy) => (
            <div key={copy} className="flex items-center">
              {FUNCTIONS.map((f) => (
                <span key={f} className="flex items-center whitespace-nowrap font-display text-[1.35rem] font-semibold uppercase tracking-[0.12em] text-gold/70 sm:text-[1.9rem]">
                  <span className="px-6 sm:px-10">{f}</span>
                  <span className="text-[0.6em] text-gold/50">✦</span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* the couple rise from the lower edge, a warm glow behind them; the bottom nav floats over their feet */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 z-[15] h-[60%] w-[min(90vw,620px)] -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(226,182,90,0.28),transparent)]"
        style={{ opacity: on ? 1 : 0, transition: "opacity 1.6s ease 0.4s" }}
      />
      <img
        src={assets.finale.couple}
        alt={`${couple.groom} and ${couple.bride}`}
        className="pointer-events-none absolute bottom-0 left-1/2 z-20 h-[44%] w-auto max-w-none -translate-x-1/2 select-none object-contain object-bottom drop-shadow-[0_-10px_30px_rgba(0,0,0,0.35)] sm:h-[62%]"
        style={{
          opacity: on ? 1 : 0,
          // Tailwind's -translate-x-1/2 centres through the `translate` property; the rise uses transform
          transform: on ? "none" : "translateY(10%)",
          transition: `opacity 1.2s ease 0.35s, transform 1.6s ${EASE} 0.35s`,
          // the photo crops the couple's arms at its sides; feather those edges into the panel
          maskImage: "linear-gradient(90deg, transparent 0%, #000 9%, #000 91%, transparent 100%)",
          WebkitMaskImage: "linear-gradient(90deg, transparent 0%, #000 9%, #000 91%, transparent 100%)",
        }}
      />

      {/* call to action and the closing line, kept above the fixed bottom navigation */}
      <div className="absolute inset-x-0 bottom-[calc(96px+env(safe-area-inset-bottom))] z-30 flex justify-center" style={rise(1.1, 16)}>
        <AddAllToCalendar className="eyebrow flex min-h-11 items-center gap-2 rounded-xl bg-gold-light px-5 py-3 text-maroon-deep shadow-[0_10px_24px_-10px_rgba(0,0,0,0.7)] transition-transform active:scale-95 sm:px-7">
          Add to calendar <span aria-hidden="true">↗</span>
        </AddAllToCalendar>
      </div>
      {/* wide screens only: on phones this line would sit over the couple */}
      <div className="absolute inset-x-0 bottom-[72px] z-30 hidden flex-wrap items-center justify-between gap-x-4 px-8 font-display text-[0.8rem] text-cream/60 sm:flex">
        <p>
          © {year} {couple.groom} &amp; {couple.bride}. With love, the Baldewa &amp; Bagri families
        </p>
        <p className="font-bold uppercase tracking-[0.12em] text-gold-light/80">{hashtag}</p>
      </div>
    </section>
  );
}
