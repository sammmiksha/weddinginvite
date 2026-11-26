import { useEffect, useState } from "react";
import { BottomNav } from "./components/BottomNav";
import { CoupleHero } from "./components/CoupleHero";
import { Countdown } from "./components/Countdown";
import { CrestHero } from "./components/CrestHero";
import { DateReveal } from "./components/DateReveal";
import { EnvelopeCover } from "./components/EnvelopeCover";
import { Events } from "./components/Events";
import { Finale } from "./components/Finale";
import { InvitationScroll } from "./components/InvitationScroll";
import { GoldDust, ScrollThread, SplitText } from "./components/Motion";
import { MusicPlayer } from "./components/MusicPlayer";
import { Gallery } from "./components/Gallery";
import { GuestPhotos } from "./components/GuestPhotos";
import { Regards } from "./components/Regards";
import { HostView } from "./components/HostView";
import { RsvpSection } from "./components/Rsvp";
import { isHostUrl } from "./rsvp";
import { Ornament } from "./components/SectionHeading";
import { Venues } from "./components/Venues";
import { Wardrobe } from "./components/Wardrobe";
import { Weather } from "./components/Weather";
import { assets, credits, sides, srTitle, venues, type Side } from "./content";

/** The envelope's opening (seal, flap, card rising, zoom into the card) plays this long before the pages show. */
const OPEN_MS = 3000;

export default function App() {
  const [opening, setOpening] = useState(false);
  const [opened, setOpened] = useState(false);
  const [coverGone, setCoverGone] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [side, setSide] = useState<Side | null>(null);
  /** the families' RSVP view, opened by the #host link */
  const [hostView, setHostView] = useState(isHostUrl);

  useEffect(() => {
    const onHash = () => setHostView(isHostUrl());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    if (!opening) return;
    const id = setTimeout(() => setOpened(true), OPEN_MS);
    return () => clearTimeout(id);
  }, [opening]);

  const chosen = side && sides[side];

  return (
    <main className="relative min-h-screen overflow-x-clip bg-background">
      <h1 className="sr-only">{srTitle}</h1>
      <div
        className="fixed inset-0 z-0 bg-no-repeat"
        style={{ backgroundImage: `url(${assets.revealBg})`, backgroundSize: "100% 100%" }}
        aria-hidden="true"
      />
      {opened && <GoldDust className="fixed inset-0 z-[5] h-full w-full" count={22} rgb="196,148,62" />}
      <MusicPlayer />
      {hostView && (
        <HostView
          onClose={() => {
            history.replaceState(null, "", window.location.pathname + window.location.search);
            setHostView(false);
          }}
        />
      )}

      {!coverGone && (
        <section
          onClick={() => setOpening(true)}
          onTransitionEnd={(e) => e.target === e.currentTarget && opened && setCoverGone(true)}
          className={`fixed inset-0 z-40 cursor-pointer transition-opacity duration-700 ${opened ? "pointer-events-none opacity-0" : "opacity-100"}`}
        >
          <EnvelopeCover opening={opening} />
        </section>
      )}

      {opened && (
        <>
          <CrestHero>
            <SplitText text="Please choose one to continue" delay={3.2} stagger={0.05} className="eyebrow mt-5 block text-maroon/65 sm:mt-6" />
            <div className="mt-4 grid w-full max-w-sm animate-rise grid-cols-2 items-stretch gap-3 px-6 [animation-delay:3.5s] sm:max-w-md sm:gap-4 sm:px-0">
              {(Object.keys(sides) as Side[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSide(key)}
                  aria-pressed={side === key}
                  className={`group relative flex items-center justify-center overflow-hidden whitespace-nowrap rounded-full border px-4 py-3.5 font-display text-sm uppercase tracking-[0.22em] transition-colors duration-500 active:scale-[0.97] sm:text-base ${
                    side === key ? "border-maroon-deep text-cream" : "border-maroon-deep/50 bg-cream/60 text-maroon-deep hover:text-cream"
                  }`}
                >
                  {/* oxblood fill sweeping in from the left */}
                  <span
                    aria-hidden="true"
                    className={`absolute inset-0 origin-left bg-maroon-deep transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      side === key ? "scale-x-100" : "scale-x-0 group-hover:scale-x-100"
                    }`}
                  />
                  <span className="relative">{sides[key].label}</span>
                </button>
              ))}
            </div>
          </CrestHero>

          {chosen && (
            <section
              id="invitation"
              className="relative z-10 flex flex-col items-center gap-8 px-8 pb-20 pt-6 text-center sm:gap-12 sm:px-16 sm:pb-28"
            >
              <InvitationScroll key={side} side={chosen} />
              <Ornament className="text-gold" delay={0.3} />
              <div className="w-full max-w-2xl animate-rise" style={{ animationDelay: "0.45s" }}>
                <DateReveal onRevealed={() => setRevealed(true)} />
              </div>
              {revealed && (
                <div className="animate-rise [animation-delay:1.4s]">
                  <p className="eyebrow mb-4 text-maroon/65">Counting down to the celebration</p>
                  <Countdown />
                </div>
              )}
            </section>
          )}
        </>
      )}

      {opened && chosen && (
        <>
          <ScrollThread />
          <div className="pb-24">
            <CoupleHero />
            <div id="itinerary" className="scroll-mt-4">
              <Events />
            </div>
            <div id="wardrobe" className="scroll-mt-4">
              <Wardrobe />
            </div>
            {/* the couple's story as hanging frames; the photo story (PhotoStory.tsx) is on hold until the client decides on its lines */}
            <div id="gallery" className="scroll-mt-4">
              <Gallery />
            </div>
            <div id="photos" className="scroll-mt-4">
              <GuestPhotos />
            </div>
            <div id="weather" className="scroll-mt-4">
              <Weather />
            </div>
            <Regards key={chosen.label} side={chosen} />
            {venues.length > 0 && (
              <div id="venue" className="scroll-mt-4">
                <Venues />
              </div>
            )}
            {credits.length > 0 && (
              <footer className="relative z-10 mx-auto w-full max-w-3xl px-6 pb-24 pt-6 text-center sm:px-10">
                <div className="mx-auto mb-3 h-px w-16 bg-gold/50" />
                {credits.map((c, i) => (
                  <p
                    key={c.label}
                    className={`${i > 0 ? "mt-2 " : ""}font-display text-xs uppercase tracking-[0.22em] text-maroon-deep`}
                  >
                    {c.label} <span className="font-semibold text-gold">{c.value}</span>
                  </p>
                ))}
              </footer>
            )}
            {/* the guest's own RSVP and travel details, just before the families' call list on the closing page */}
            <div id="rsvp" className="scroll-mt-4">
              <RsvpSection />
            </div>
          </div>
          {/* the closing page runs edge to edge and ends the invitation; it keeps its own room for the nav */}
          <Finale />
          <BottomNav />
        </>
      )}
    </main>
  );
}
