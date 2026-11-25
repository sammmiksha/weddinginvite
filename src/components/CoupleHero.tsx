import { useRef } from "react";
import { assets, couple } from "../content";
import { ramp, useReducedMotion, useScrollProgress } from "../useScrollProgress";
import { WriteOn } from "./Motion";
import { Ornament } from "./SectionHeading";

/** Arch window the portrait first appears in: insets (top, right, bottom, left, in %) at the start. */
const ARCH = { t: 16, r: 13, b: 20, l: 13 };

/** clip-path for the portrait `e` of the way from the arched window to full screen. */
const archClip = (e: number, grow = 0) => {
  const k = 1 - e;
  const radius = 50 * k;
  return `inset(${ARCH.t * k - grow}% ${ARCH.r * k - grow}% ${ARCH.b * k - grow}% ${ARCH.l * k - grow}% round ${radius}% ${radius}% 0 0 / ${radius * 0.62}% ${radius * 0.62}% 0 0)`;
};

/**
 * Pinned scene: the couple's portrait waits in an arched window, opens out to fill the screen as the guest
 * scrolls while the photo settles from a zoom, then their names are written in gold across it.
 */
export function CoupleHero() {
  const ref = useRef<HTMLElement>(null);
  const reduced = useReducedMotion();
  const scrolled = useScrollProgress(ref);
  const p = reduced ? 1 : scrolled;

  const open = ramp(p, 0.04, 0.42);
  const settle = ramp(p, 0, 0.7);
  const shade = ramp(p, 0.3, 0.55);
  const fade = (from: number, to: number) => {
    const t = ramp(p, from, to);
    return { opacity: t, transform: `translateY(${(1 - t) * 16}px)` };
  };

  return (
    <section
      ref={ref}
      className={`relative z-10 ${reduced ? "h-svh" : "h-[260svh]"}`}
      aria-label={`${couple.groom} weds ${couple.bride}`}
    >
      <div className="sticky top-0 h-svh overflow-hidden">
        <div className="relative mx-auto h-full w-full max-w-[62svh]">
          <p className="eyebrow absolute inset-x-0 top-[8%] text-center text-maroon/70" style={{ opacity: 1 - ramp(p, 0.04, 0.2) }}>
            Scroll to step inside
          </p>
          {/* gold frame: the same arch, a hair larger, behind the photo */}
          <div className="absolute inset-0 bg-gold" style={{ clipPath: archClip(open, 0.9), opacity: 1 - open }} />
          <div className="absolute inset-0 overflow-hidden bg-maroon-deep" style={{ clipPath: archClip(open) }}>
            <img
              src={assets.hero.src}
              alt={`${couple.groom} and ${couple.bride}`}
              className="absolute inset-0 h-full w-full object-cover"
              style={{
                objectPosition: assets.hero.focus,
                transformOrigin: assets.hero.focus,
                transform: `scale(${1.32 - 0.32 * settle})`,
              }}
            />
            <div
              className="absolute inset-0 bg-[linear-gradient(to_top,rgba(30,8,10,0.92)_0%,rgba(30,8,10,0.55)_32%,transparent_60%),linear-gradient(to_bottom,rgba(30,8,10,0.4),transparent_22%)]"
              style={{ opacity: shade }}
            />
            <div className="absolute inset-x-0 bottom-0 px-8 pb-32 text-center text-cream">
              <p className="eyebrow text-cream/75" style={fade(0.42, 0.52)}>
                Together with their families
              </p>
              <p className="mt-4 font-swash text-[4.2rem] leading-[1.1] sm:text-[5rem]">
                <WriteOn progress={ramp(p, 0.48, 0.64)} className="px-2 text-name">
                  {couple.groom}
                </WriteOn>
              </p>
              <p className="my-1 font-display text-xl italic text-cream/80" style={fade(0.62, 0.7)}>
                weds
              </p>
              <p className="font-swash text-[4.2rem] leading-[1.1] sm:text-[5rem]">
                <WriteOn progress={ramp(p, 0.68, 0.84)} className="px-2 text-name">
                  {couple.bride}
                </WriteOn>
              </p>
              <Ornament className="mt-5 text-gold-light/80" show={p > 0.86} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
