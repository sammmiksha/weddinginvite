import { useEffect, useState } from "react";
import { weddingDate } from "../content";

function remaining() {
  const total = Math.floor(Math.max(0, weddingDate.getTime() - Date.now()) / 1000);
  return {
    Days: Math.floor(total / 86400),
    Hours: Math.floor((total % 86400) / 3600),
    Minutes: Math.floor((total % 3600) / 60),
    Seconds: total % 60,
  };
}

/** One odometer wheel: a column of 0–9 that rolls to the current digit. */
function Wheel({ digit }: { digit: number }) {
  return (
    <span className="relative inline-block h-[1.1em] w-[0.56em] overflow-hidden align-top">
      <span
        className="absolute inset-x-0 top-0 flex flex-col transition-transform duration-[900ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        style={{ transform: `translateY(${-digit * 1.1}em)` }}
      >
        {Array.from({ length: 10 }, (_, n) => (
          <span key={n} className="block h-[1.1em] text-center leading-[1.1em]">
            {n}
          </span>
        ))}
      </span>
    </span>
  );
}

export function Countdown() {
  // wheels start at zero and roll up to the real values just after they appear
  const [left, setLeft] = useState({ Days: 0, Hours: 0, Minutes: 0, Seconds: 0 });

  useEffect(() => {
    const first = setTimeout(() => setLeft(remaining()), 250);
    const id = setInterval(() => setLeft(remaining()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  return (
    <div className="flex items-stretch justify-center divide-x divide-gold/50" role="timer" aria-live="off">
      {Object.entries(left).map(([label, value]) => {
        const digits = String(value).padStart(2, "0");
        return (
          <div key={label} className="min-w-[72px] px-3 text-center sm:min-w-[96px] sm:px-5">
            <div
              className="font-display text-4xl font-light tabular-nums lining-nums text-maroon-deep sm:text-5xl"
              aria-label={`${value} ${label}`}
            >
              {Array.from(digits, (d, i) => (
                <Wheel key={digits.length - i} digit={Number(d)} />
              ))}
            </div>
            <div className="mt-2 text-[9px] uppercase tracking-[0.3em] text-maroon/60">{label}</div>
          </div>
        );
      })}
    </div>
  );
}
