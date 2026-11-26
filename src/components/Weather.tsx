import { weather } from "../content";
import { CountUp } from "./Motion";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

/** Fine gold line icons: the sun's rays turn slowly, clouds drift. */
function SkyIcon({ sky }: { sky: string }) {
  const rays = (
    <path
      className="animate-spin-slow [transform-box:fill-box] [transform-origin:center]"
      d="M12 3v2.2M12 18.8V21M3 12h2.2M18.8 12H21M5.6 5.6l1.6 1.6M16.8 16.8l1.6 1.6M5.6 18.4l1.6-1.6M16.8 7.2l1.6-1.6"
    />
  );
  const sun = (
    <g>
      <circle cx="12" cy="12" r="4.2" />
      {rays}
    </g>
  );
  const cloud = (
    <path className="animate-drift" d="M8 19h9.5a3.5 3.5 0 0 0 .4-7A5.5 5.5 0 0 0 7.3 10.6 4.2 4.2 0 0 0 8 19Z" fill="#FBF6EA" />
  );
  return (
    <svg viewBox="0 0 24 24" className="h-8 w-8 overflow-visible" fill="none" stroke="var(--gold-muted)" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {sky === "sun" && sun}
      {sky === "sun-cloud" && <g transform="translate(-3 -3) scale(0.85)">{sun}</g>}
      {sky !== "sun" && cloud}
    </svg>
  );
}

/** "26°" → 26 */
const degrees = (t: string) => Number.parseInt(t, 10);

export function Weather() {
  return (
    <section className="relative z-10 mx-auto w-full max-w-2xl px-6 pb-20 sm:px-10">
      <SectionHeading eyebrow="Seasonal averages" title={weather.title} />
      <Reveal>
        <div className="relative rounded-[28px] border border-gold/50 bg-cream/90 px-4 py-8 shadow-[0_24px_50px_-36px_rgba(60,20,10,0.6)] backdrop-blur-sm sm:px-8">
          <div className="pointer-events-none absolute inset-1.5 rounded-[23px] border border-gold/20" aria-hidden="true" />
          <p className="mx-auto max-w-md text-center font-display text-base italic leading-relaxed text-maroon-deep/80 sm:text-lg">
            {weather.blurb}
          </p>
          <div className="mt-7 grid grid-cols-3 divide-x divide-gold/35">
            {weather.days.map((d, i) => (
              <Reveal key={d.key} delay={0.15 + i * 0.12} className="flex flex-col items-center gap-1 px-2 text-center">
                <SkyIcon sky={d.sky} />
                <span className="eyebrow mt-1 text-maroon/60">{d.date}</span>
                <p className="mt-1 font-display text-4xl font-light leading-none lining-nums text-maroon-deep">
                  <CountUp to={degrees(d.high)} duration={1400 + i * 200} />°
                </p>
                <p className="font-display text-base lining-nums text-maroon-deep/60">
                  low <CountUp to={degrees(d.low)} duration={1400 + i * 200} />°
                </p>
                <p className="mt-1 font-display text-sm italic leading-tight text-maroon-deep/70">{d.note}</p>
              </Reveal>
            ))}
          </div>
        </div>
      </Reveal>
    </section>
  );
}
