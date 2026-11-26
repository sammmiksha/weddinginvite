import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { venues } from "../content";

/** The invitation's sections in page order. */
const NAV_SECTIONS = [
  { id: "home", label: "Home" },
  { id: "venue", label: "Venue" },
  { id: "itinerary", label: "Events" },
  { id: "wardrobe", label: "Attire" },
  { id: "gallery", label: "Our Story" },
  { id: "weather", label: "Weather" },
  // the guest's own RSVP, with the families' call list on the closing page just below it
  { id: "rsvp", label: "RSVP" },
].filter((s) => s.id !== "venue" || venues.length > 0);

export function BottomNav() {
  const [active, setActive] = useState("home");
  const listRef = useRef<HTMLUListElement>(null);
  const [bar, setBar] = useState({ left: 0, width: 0 });

  // one gold underline glides to whichever section is on screen
  useLayoutEffect(() => {
    const btn = listRef.current?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (btn) setBar({ left: btn.offsetLeft + 10, width: btn.offsetWidth - 20 });
  }, [active]);

  useEffect(() => {
    const onScroll = () => {
      const line = window.innerHeight * 0.42;
      let current = NAV_SECTIONS[0].id;
      for (const s of NAV_SECTIONS) {
        const el = document.getElementById(s.id);
        if (el && el.getBoundingClientRect().top <= line) current = s.id;
      }
      setActive(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      aria-label="Section navigation"
      className="fixed inset-x-3 z-[60] mx-auto max-w-xl rounded-full border border-gold/40 bg-crimson/95 shadow-[0_14px_34px_-14px_rgba(40,0,8,0.7)] backdrop-blur-xl"
      style={{ bottom: "calc(env(safe-area-inset-bottom) + 10px)" }}
    >
      <ul ref={listRef} className="relative mx-auto flex max-w-xl justify-between overflow-x-auto rounded-full px-2 [scrollbar-width:none] sm:px-3 [&::-webkit-scrollbar]:hidden">
        {NAV_SECTIONS.map((s) => {
          const isActive = active === s.id;
          return (
            <li key={s.id} className="shrink-0">
              <button
                type="button"
                data-id={s.id}
                onClick={() => document.getElementById(s.id)?.scrollIntoView({ behavior: "smooth", block: "start" })}
                aria-current={isActive ? "true" : undefined}
                // 15px title case: all six tabs fit a 360px phone at a readable size (12px capitals would not)
                className={`px-[4px] py-4 font-display text-[15px] font-semibold leading-none tracking-[0.01em] transition-colors duration-500 min-[380px]:px-[5px] sm:px-3 ${
                  isActive ? "text-gold-light" : "text-cream/60 hover:text-cream"
                }`}
              >
                {s.label}
              </button>
            </li>
          );
        })}
        <li
          aria-hidden="true"
          className="pointer-events-none absolute bottom-2.5 h-[2px] rounded-full bg-gold-light shadow-[0_0_8px_var(--gold-light)] transition-[left,width] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ left: bar.left, width: bar.width }}
        />
      </ul>
    </nav>
  );
}
