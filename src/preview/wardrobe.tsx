// Preview: the wardrobe poster's guests walk in when it scrolls into view, the women from the left and the men
// from the right, and settle exactly where the poster has them. Not part of the invitation: open
// /preview/wardrobe.html on the dev server.
//
// The poster is flattened, so wardrobe-split/build_wardrobe_split.py cuts it into three full-size layers in
// public/assets/wardrobe/split/: the empty stage, the women and the men. They stack on the poster's own box; once the
// guests settle, the original poster fades in over them, so the resting state is the poster itself.
//
// Each group moves as one: the guests within a group overlap one another, and a guest moving on its own would
// show the hole where the guest in front of them was cut out.

import { StrictMode, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { wardrobe } from "../content";
import "../index.css";

const look = wardrobe.find((l) => l.key === "wedding")!;

const EASE_IN = "cubic-bezier(0.33, 1, 0.68, 1)";
const EASE_SETTLE = "cubic-bezier(0.45, 0, 0.55, 1)";
/** The men set off this long after the women (ms). */
const MEN_DELAY = 280;
/** How far past their place the guests drift before settling back, as a share of the poster's width. */
const SETTLE = 1.2;

/** A group's walk in from `side` (-1 left, 1 right): in from beyond the edge, a touch past its place, then home. */
function walkIn(el: HTMLElement, side: -1 | 1, delay: number, duration: number) {
  const move = el.animate(
    [
      { transform: `translate3d(${side * 100}%,0,0)`, easing: EASE_IN },
      { transform: `translate3d(${-side * SETTLE}%,0,0)`, offset: 0.8, easing: EASE_SETTLE },
      { transform: "translate3d(0,0,0)" },
    ],
    { duration, delay, fill: "both" },
  );
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duration * 0.35, delay, easing: "ease-out", fill: "both" });
  return move.finished;
}

function Poster() {
  const cardRef = useRef<HTMLDivElement>(null);
  const womenRef = useRef<HTMLImageElement>(null);
  const menRef = useRef<HTMLImageElement>(null);
  const finalRef = useRef<HTMLImageElement>(null);
  const replayRef = useRef<() => void>(() => {});

  useEffect(() => {
    const card = cardRef.current!;
    const women = womenRef.current!;
    const men = menRef.current!;
    const final = finalRef.current!;
    const imgs = [...card.querySelectorAll("img")];
    let run = 0;

    const showPoster = () => {
      final.getAnimations().forEach((a) => a.cancel());
      final.style.opacity = "1";
    };

    const play = async () => {
      const id = ++run;
      [women, men, final].forEach((el) => el.getAnimations().forEach((a) => a.cancel()));
      final.style.opacity = "0";
      if (matchMedia("(prefers-reduced-motion: reduce)").matches) return showPoster();
      try {
        // on a slow connection the walk waits for its layers; it never starts with a guest missing
        await Promise.all(imgs.map((img) => img.decode()));
      } catch {
        return showPoster();
      }
      if (id !== run) return;
      const duration = matchMedia("(min-width: 768px)").matches ? 1700 : 1350;
      await Promise.all([walkIn(women, -1, 0, duration), walkIn(men, 1, MEN_DELAY, duration)]);
      if (id !== run) return;
      final.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: "ease", fill: "forwards" });
    };
    replayRef.current = play;

    // once per visit: the first time most of the poster is on screen
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        io.disconnect();
        play();
      },
      { threshold: 0.45 },
    );
    io.observe(card);
    return () => {
      io.disconnect();
      run++;
    };
  }, []);

  return (
    <div className="flex flex-col items-center gap-4">
      <div ref={cardRef} className="ward-card relative aspect-[9/16] w-[min(86vw,calc(min(78svh,680px)*9/16))]">
        <img src={look.layers.stage} alt="" className="absolute inset-0" draggable={false} />
        <img ref={menRef} src={look.layers.men} alt="" className="absolute inset-0 opacity-0" draggable={false} />
        <img ref={womenRef} src={look.layers.women} alt="" className="absolute inset-0 opacity-0" draggable={false} />
        <img
          ref={finalRef}
          src={look.poster}
          alt={`${look.name} wardrobe guide: ${look.attire}`}
          className="absolute inset-0 opacity-0 motion-reduce:opacity-100"
          draggable={false}
          width={900}
          height={1600}
        />
      </div>
      <button
        type="button"
        onClick={() => replayRef.current()}
        className="rounded-full border border-maroon-deep/40 bg-cream/70 px-5 py-2 font-display text-lg text-maroon-deep transition hover:bg-cream"
      >
        Replay
      </button>
    </div>
  );
}

function Page() {
  return (
    <main className="overflow-x-clip">
      <section className="grid min-h-svh place-items-center px-6 text-center">
        <div>
          <p className="ward-caps text-maroon-deep/60">Preview · not part of the invitation</p>
          <h1 className="mt-3 font-swash text-[2.6rem] leading-tight text-maroon">Split entrance</h1>
          <p className="mx-auto mt-3 max-w-md font-display text-lg text-maroon/75">
            The women walk in from the left, the men from the right, once the poster comes into view.
          </p>
          <p className="mt-10 font-display text-lg text-maroon/70">Scroll down ↓</p>
        </div>
      </section>

      <section aria-label="Wardrobe guide" className="flex min-h-svh flex-col items-center justify-center py-10">
        <h2 className="mb-3 text-center font-swash text-[2.4rem] leading-tight text-maroon">Wardrobe Guide</h2>
        <Poster />
      </section>

      <section className="grid min-h-[80svh] place-items-center px-6 text-center">
        <p className="font-display text-lg text-maroon/70">
          …the rest of the site. Scroll back up: the guests stay put (it plays once per visit; Replay runs it again).
        </p>
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
