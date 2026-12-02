// Event times and "add to calendar" links. Times in content.ts are Indian Standard Time (UTC+05:30).
import { coupleNames, eventHours, hashtag, weddingVenue, type WeddingEvent } from "./content";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface CalendarEntry {
  ev: WeddingEvent;
  /** "YYYY-MM-DD" */
  date: string;
}

/** "2027-02-14" → "14th February 2027" */
export function formatDay(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const suffix = d % 100 >= 11 && d % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][d % 10] ?? "th");
  return `${d}${suffix} ${MONTHS[m - 1]} ${y}`;
}

/** "18:30" → "6:30 PM" */
export function formatTime(start: string) {
  const [h, min] = start.split(":").map(Number);
  return `${h % 12 || 12}:${String(min).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** UTC basic format used by both Google Calendar and iCalendar: 20270214T083000Z */
const utcStamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Start/end instants plus the title and notes every calendar shows for one event. */
function describe({ ev, date }: CalendarEntry) {
  const from = new Date(`${date}T${ev.start}:00+05:30`);
  return {
    from: utcStamp(from),
    to: utcStamp(new Date(from.getTime() + eventHours * 3_600_000)),
    title: `${ev.title} · ${coupleNames}'s Wedding`,
    notes: [ev.subtitle, hashtag].filter(Boolean).join(" · "),
  };
}

/**
 * Google Calendar links carry a single event, so the whole programme goes in as one entry spanning
 * all three days, with every function's day, time and venue listed in its notes.
 */
export function googleCalendarAllUrl(entries: CalendarEntry[]) {
  const spans = entries.map(describe);
  const programme = entries.map(({ ev, date }) =>
    [`${formatDay(date)}, ${formatTime(ev.start)} — ${ev.title}`, ev.subtitle && `(${ev.subtitle})`, ev.venue && `@ ${ev.venue}`]
      .filter(Boolean)
      .join(" "),
  );
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `${coupleNames}'s Wedding`,
    dates: `${spans[0].from}/${spans[spans.length - 1].to}`,
    details: [...programme, "", hashtag].join("\n"),
    ctz: "Asia/Kolkata",
    location: weddingVenue.address,
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");

function icsCalendar(entries: CalendarEntry[]) {
  const now = utcStamp(new Date());
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Koshal & Krishna//Wedding Invite//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH"];
  for (const entry of entries) {
    const { from, to, title, notes } = describe(entry);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${entry.date}-${entry.ev.id}@koshalkrishna.invite`,
      `DTSTAMP:${now}`,
      `DTSTART:${from}`,
      `DTEND:${to}`,
      `SUMMARY:${icsText(title)}`,
      `DESCRIPTION:${icsText(notes)}`,
      `LOCATION:${icsText(entry.ev.venue ?? weddingVenue.address)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  // RFC 5545 folds content lines longer than 75 octets; continuation lines start with a space.
  return lines.map((line) => line.match(/.{1,72}/gu)?.join("\r\n ") ?? line).join("\r\n") + "\r\n";
}

/** Downloads an .ics file; iPhone Safari and Outlook open it straight in their calendar. */
export function downloadIcs(fileName: string, entries: CalendarEntry[]) {
  const url = URL.createObjectURL(new Blob([icsCalendar(entries)], { type: "text/calendar;charset=utf-8" }));
  const link = Object.assign(document.createElement("a"), { href: url, download: `${fileName}.ics` });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
