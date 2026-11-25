import { useEffect, useRef, useState } from "react";
import { assets, music } from "../content";

/** Ramps `audio.volume` to `target` over `ms`, then calls `done`. Returns a cancel fn. */
function fade(audio: HTMLAudioElement, target: number, ms: number, done?: () => void) {
  const from = audio.volume;
  const start = performance.now();
  let raf = 0;
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / ms);
    audio.volume = Math.min(music.volume, Math.max(0, from + (target - from) * t));
    if (t < 1) raf = requestAnimationFrame(step);
    else done?.();
  };
  raf = requestAnimationFrame(step);
  return () => cancelAnimationFrame(raf);
}

async function startFrom(audio: HTMLAudioElement) {
  if (audio.currentTime < music.startAt) audio.currentTime = music.startAt;
  audio.volume = 0;
  await audio.play();
}

/** Background song with a floating mute toggle. Tries to autoplay; browsers may block until the user taps. */
export function MusicPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    let cancelFade = () => {};
    const tryPlay = () =>
      startFrom(audio)
        .then(() => {
          setPlaying(true);
          cancelFade = fade(audio, music.volume, 600);
        })
        .catch(() => {});
    if (audio.readyState >= 1) tryPlay();
    else audio.addEventListener("loadedmetadata", tryPlay, { once: true });
    return () => {
      audio.removeEventListener("loadedmetadata", tryPlay);
      cancelFade();
    };
  }, []);

  const toggle = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      startFrom(audio)
        .then(() => {
          setPlaying(true);
          fade(audio, music.volume, 700);
        })
        .catch(() => {});
    } else {
      fade(audio, 0, 500, () => {
        audio.pause();
        setPlaying(false);
      });
    }
  };

  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" } as const;

  return (
    <>
      {/* only the song's header loads up front; the audio itself streams once it plays */}
      <audio ref={audioRef} src={assets.song} preload="metadata" playsInline />
      <button
        type="button"
        onClick={toggle}
        aria-label={playing ? "Stop music" : "Play music"}
        // clear of the notch and rounded corners on phones that have them
        style={{ marginTop: "env(safe-area-inset-top)", marginRight: "env(safe-area-inset-right)" }}
        className="fixed right-4 top-4 z-[70] flex h-11 w-11 items-center justify-center rounded-full border border-gold/60 bg-[oklch(0.34_0.13_25)]/90 text-gold shadow-[0_8px_24px_-8px_rgba(60,10,10,0.6)] backdrop-blur-md transition-transform active:scale-90 sm:right-6 sm:top-6"
      >
        {playing ? (
          // equaliser bars dancing while the song plays
          <span className="flex h-4 items-end gap-[3px]" aria-hidden="true">
            {[0, 0.3, 0.15, 0.45].map((delay) => (
              <span
                key={delay}
                className="h-full w-[2px] origin-bottom rounded-full bg-current"
                style={{ animation: `eq ${0.9 + delay}s ease-in-out ${delay}s infinite` }}
              />
            ))}
          </span>
        ) : (
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor" aria-hidden="true">
            <path d="M3 10v4h4l5 5V5L7 10H3z" />
            <path d="M16 9a3 3 0 0 1 0 6" {...stroke} />
            <line x1="17" y1="8" x2="22" y2="13" {...stroke} />
            <line x1="22" y1="8" x2="17" y2="13" {...stroke} />
          </svg>
        )}
      </button>
    </>
  );
}
