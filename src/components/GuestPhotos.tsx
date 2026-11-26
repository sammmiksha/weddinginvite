import { guestPhotos as copy } from "../content";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

/**
 * The guests' shared photos. Sharing isn't open yet (the family will switch it on), so for now the page holds its
 * place with a note of what's coming.
 */
export function GuestPhotos() {
  return (
    <section aria-label={copy.title} className="relative z-10 pb-16 pt-12 sm:pb-24 sm:pt-20">
      <div className="mx-auto w-full max-w-2xl px-6 sm:px-10">
        <SectionHeading eyebrow={copy.eyebrow} title={copy.title} />
        <Reveal>
          <div className="relative overflow-hidden rounded-[28px] border border-gold/50 bg-cream/90 px-6 py-12 text-center shadow-[0_24px_50px_-36px_rgba(60,20,10,0.6)] backdrop-blur-sm">
            <div className="pointer-events-none absolute inset-1.5 rounded-[23px] border border-gold/20" aria-hidden="true" />
            <span className="mx-auto grid size-16 place-items-center rounded-full border border-gold/50 text-maroon" aria-hidden="true">
              <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8.5h3l1.6-2.5h6.8L17 8.5h3v10H4v-10Z" />
                <circle cx="12" cy="13" r="3.4" />
              </svg>
            </span>
            <h3 className="mt-5 font-display text-2xl text-maroon-deep">{copy.emptyTitle}</h3>
            <p className="mx-auto mt-2 max-w-sm font-display text-lg italic leading-snug text-maroon/70">{copy.emptyBody}</p>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
