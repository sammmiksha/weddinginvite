import { venues } from "../content";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

export function Venues() {
  return (
    <section className="relative z-10 mx-auto w-full max-w-3xl px-6 pb-20 sm:px-10 sm:pb-28">
      <SectionHeading eyebrow="Where to find us" title={venues.length > 1 ? "The Venues" : "The Venue"} />
      <div className={venues.length > 1 ? "grid grid-cols-2 gap-3 sm:gap-6" : "mx-auto grid max-w-sm"}>
        {venues.map((v, i) => (
          <Reveal key={v.key} delay={i * 0.1}>
            <article className="grid h-full grid-rows-[3.4rem_2.6rem_auto] text-center sm:grid-rows-[4rem_3rem_auto]">
              <p className="flex items-center justify-center font-display text-base uppercase leading-snug tracking-[0.12em] text-maroon-deep sm:text-lg">
                {v.label}
              </p>
              <p className="flex items-center justify-center font-display text-sm italic leading-snug text-maroon/75 sm:text-base">
                {v.name}
              </p>
              <a
                href={v.mapUrl}
                target="_blank"
                rel="noreferrer"
                className="eyebrow mt-2 inline-flex h-10 items-center justify-center self-end rounded-full border border-maroon-deep/50 px-3 text-maroon-deep transition-colors hover:bg-maroon-deep hover:text-cream sm:h-12 sm:px-6"
              >
                View on map
              </a>
            </article>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
