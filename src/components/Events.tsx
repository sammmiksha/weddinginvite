import { Capacitor } from "@capacitor/core";
import { useRef, type ReactNode } from "react";
import { downloadIcs, formatDay, formatTime, googleCalendarAllUrl, type CalendarEntry } from "../calendar";
import { eventDays } from "../content";
import { ramp, useViewProgress } from "../useScrollProgress";
import { useInView } from "./Motion";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";

/**
 * One button after the programme adds every function at once. iPhones, iPads and Macs open an .ics
 * file straight into Apple Calendar with each function as its own entry; everyone else (Android,
 * Windows, and the Android app, which can't save files) gets one Google Calendar entry covering all
 * three days, with the full programme in its notes.
 */
const useIcs = !Capacitor.isNativePlatform() && /iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent);
const allEntries: CalendarEntry[] = eventDays.flatMap((day) => day.events.map((ev) => ({ ev, date: day.date })));

const buttonClass =
  "eyebrow inline-block rounded-full border border-maroon-deep/60 px-6 py-3 text-maroon-deep transition-colors hover:bg-maroon-deep hover:text-cream";

/** The one "add everything" calendar action; also the call to action on the closing screen. */
export function AddAllToCalendar({ className = buttonClass, children = "Add all events to calendar" }: { className?: string; children?: ReactNode }) {
  return useIcs ? (
    <button type="button" onClick={() => downloadIcs("koshal-krishna-wedding", allEntries)} className={className}>
      {children}
    </button>
  ) : (
    <a href={googleCalendarAllUrl(allEntries)} target="_blank" rel="noopener" className={className}>
      {children}
    </a>
  );
}

function EventRow({ entry, index }: { entry: CalendarEntry; index: number }) {
  const ref = useRef<HTMLLIElement>(null);
  const on = useInView(ref, 0.5);
  const { ev } = entry;
  const [time, meridiem] = formatTime(ev.start).split(" ");
  return (
    <li ref={ref} className="relative grid grid-cols-[var(--time)_1fr] gap-x-8 border-t border-gold/25 py-6 first:border-t-0">
      {/* bead on the timeline lights up as the row arrives */}
      <span
        aria-hidden="true"
        className="absolute top-[2.15rem] h-2.5 w-2.5 rounded-full border border-gold-deep bg-cream"
        style={{
          left: "calc(var(--time) + 1rem)",
          transform: `translateX(-50%) rotate(45deg) scale(${on ? 1 : 0})`,
          backgroundColor: on ? "var(--gold)" : undefined,
          transition: "transform 0.7s cubic-bezier(0.34,1.56,0.64,1) 0.2s, background-color 0.6s ease 0.4s",
        }}
      />
      <p
        className="pt-1 text-right font-display leading-none text-gold-deep"
        style={{ opacity: on ? 1 : 0, transform: on ? "none" : "translateX(-16px)", transition: "all 0.9s cubic-bezier(0.22,1,0.36,1) 0.1s" }}
      >
        <span className="block text-2xl tabular-nums lining-nums sm:text-3xl">{time}</span>
        <span className="mt-1 block text-[10px] uppercase tracking-[0.3em]">{meridiem}</span>
      </p>
      <Reveal x={36} delay={0.15 + index * 0.04} className="min-w-0 text-left">
        <h3 className="font-display text-[1.65rem] leading-tight text-maroon-deep sm:text-3xl">{ev.title}</h3>
        {ev.subtitle && <p className="mt-0.5 font-display text-base italic text-maroon/70">{ev.subtitle}</p>}
        {ev.venue && <p className="mt-1 font-display text-base text-maroon/80">{ev.venue}</p>}
      </Reveal>
    </li>
  );
}

function DayPanel({ day, index }: { day: (typeof eventDays)[number]; index: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const pass = useViewProgress(ref);
  const label = String(index + 1).padStart(2, "0");
  return (
    <Reveal>
      <div
        ref={ref}
        className="relative overflow-hidden rounded-[28px] border border-gold/50 bg-cream/90 px-6 pb-4 pt-8 shadow-[0_24px_50px_-36px_rgba(60,20,10,0.6)] backdrop-blur-sm [--time:4rem] sm:px-10 sm:[--time:5rem]"
      >
        <div className="pointer-events-none absolute inset-1.5 rounded-[23px] border border-gold/20" aria-hidden="true" />
        {/* outline numeral drifting gently behind the header, kept clear of the card's rounded edges */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-5 top-3 font-display text-[3.25rem] font-light leading-none text-transparent opacity-45 lining-nums [-webkit-text-stroke:1px_var(--gold)] sm:right-7 sm:top-4 sm:text-[4.5rem]"
          style={{ transform: `translateY(${(pass - 0.5) * 10}px)` }}
        >
          {label}
        </span>
        <header className="relative text-center">
          <p className="eyebrow text-gold-deep">Day {label}</p>
          <p className="mt-1 font-display text-xl uppercase tracking-[0.18em] lining-nums text-maroon-deep sm:text-2xl">
            {formatDay(day.date)}
          </p>
        </header>
        <ul className="relative mt-4">
          {/* the timeline draws itself down the panel as it scrolls through the screen */}
          <span
            aria-hidden="true"
            className="absolute bottom-8 top-8 w-px origin-top bg-gradient-to-b from-gold via-gold/70 to-gold/10"
            style={{ left: "calc(var(--time) + 1rem)", transform: `scaleY(${ramp(pass, 0.12, 0.55)})` }}
          />
          {day.events.map((ev, i) => (
            <EventRow key={ev.id} entry={{ ev, date: day.date }} index={i} />
          ))}
        </ul>
      </div>
    </Reveal>
  );
}

export function Events() {
  return (
    <section className="relative z-10 pb-20 pt-16 sm:pb-28 sm:pt-24">
      <div className="relative mx-auto w-full max-w-2xl px-6 sm:px-10">
        <SectionHeading eyebrow="Three days of celebration" title="Wedding Events" />
        <div className="space-y-8">
          {eventDays.map((day, i) => (
            <DayPanel key={day.id} day={day} index={i} />
          ))}
        </div>
        <Reveal className="mt-10 text-center">
          <AddAllToCalendar />
        </Reveal>
      </div>
    </section>
  );
}
