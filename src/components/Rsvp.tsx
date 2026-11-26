import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { couple, rsvpCopy as copy, type Side } from "../content";
import {
  loadSavedRsvp,
  normalisePhone,
  refreshRoom,
  rsvpConnected,
  RsvpError,
  saveRsvp,
  type Companion,
  type GuestRsvp,
  type RsvpErrorCode,
  type RsvpStatus,
  type SavedRsvp,
  type Travel,
  type TravelMode,
} from "../rsvp";
import { Reveal } from "./Reveal";

type Step = "who" | "saving" | "companions" | "hub" | "travel" | "status";

const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "";

const primaryBtn =
  "w-full rounded-full bg-crimson px-6 py-4 font-display text-lg font-semibold text-ivory shadow-[0_12px_24px_-14px_rgba(40,0,8,0.8)] transition active:scale-[0.98] disabled:opacity-50";
const linkBtn = "mx-auto block py-3 font-display text-base text-maroon underline decoration-gold/60 underline-offset-4";
const field =
  "w-full rounded-2xl border border-gold/50 bg-white/70 px-4 py-3.5 font-display text-lg text-maroon-deep placeholder:text-maroon/35 focus:border-maroon focus:outline-none focus:ring-2 focus:ring-gold/40";
const label = "eyebrow mb-2 block text-maroon/70";

/**
 * "Slide to say yes": the guest drags the gold knob across the track to confirm they are attending. The knob is a
 * button, so the keyboard confirms with Enter or Space; a plain tap on it does nothing, so a stray touch never
 * answers for anyone.
 */
function SlideToConfirm({ onConfirm }: { onConfirm: () => void }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ start: number; max: number } | null>(null);
  const [x, setX] = useState(0);
  const [settling, setSettling] = useState(false);
  const knob = 48;

  const end = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    setSettling(true);
    if (x >= d.max * 0.85) {
      setX(d.max);
      navigator.vibrate?.(12);
      window.setTimeout(onConfirm, 220);
      window.setTimeout(() => setX(0), 900);
    } else setX(0);
  };

  return (
    <div ref={trackRef} className="relative h-14 select-none rounded-full border border-champagne/35 bg-ivory/10 p-1 [touch-action:pan-y]">
      {/* the track fills with gold behind the knob as it travels */}
      <div
        aria-hidden="true"
        className="absolute inset-y-1 left-1 rounded-full bg-champagne/25"
        style={{ width: x + knob, transition: settling ? "width 0.3s ease" : undefined }}
      />
      <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center pl-10 font-display text-lg text-champagne-soft" style={{ opacity: 1 - x / 160 }}>
        {copy.slide}
      </span>
      <button
        type="button"
        aria-label={copy.slideLabel}
        onClick={(e) => e.detail === 0 && onConfirm()}
        onPointerDown={(e) => {
          const track = trackRef.current;
          if (!track) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { start: e.clientX - x, max: track.clientWidth - knob - 8 };
          setSettling(false);
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) setX(Math.max(0, Math.min(d.max, e.clientX - d.start)));
        }}
        onPointerUp={end}
        onPointerCancel={end}
        className="relative grid size-12 cursor-grab place-items-center rounded-full bg-[linear-gradient(160deg,#f2dda6,var(--champagne)_45%,var(--gold-muted))] text-wine shadow-[0_6px_14px_-6px_rgba(13,9,10,0.7)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-champagne active:cursor-grabbing"
        style={{ transform: `translateX(${x}px)`, transition: settling ? "transform 0.3s cubic-bezier(0.22,1,0.36,1)" : undefined }}
      >
        <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
    </div>
  );
}

/** Small line icons for the task cards. */
const ICONS: Record<string, ReactNode> = {
  travel: <path d="M3 13.5 21 6l-4.5 15-4-6.5L3 13.5Zm9.5 1L21 6" />,
  people: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c.6-3.6 3-5.5 6-5.5s5.4 1.9 6 5.5M16 5.2a3 3 0 0 1 0 5.6M18 14.8c1.6.7 2.6 2.3 3 5.2" />
    </>
  ),
  room: (
    <>
      <path d="M4 20V6.5L12 3l8 3.5V20H4Z" />
      <path d="M9.5 20v-6h5v6M12 9h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
};

function TaskCard({ icon, title, body, action, onClick }: { icon: string; title: string; body: string; action: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-4 rounded-[22px] border border-gold/40 bg-white/75 p-4 text-left shadow-[0_14px_30px_-24px_rgba(60,20,10,0.6)] transition active:scale-[0.99]"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-gold/40 bg-ivory text-maroon">
        <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {ICONS[icon]}
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-semibold leading-tight text-maroon-deep">{title}</span>
        <span className="mt-0.5 block font-display text-[0.95rem] leading-snug text-maroon/70">{body}</span>
      </span>
      <span className="shrink-0 font-display text-base font-semibold text-maroon">{action} →</span>
    </button>
  );
}

/** Two to four answers as pills in a row; one tap chooses. */
function Choice<T extends string>({ value, options, onChange }: { value: T | null; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup">
      {options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={value === v}
          onClick={() => onChange(v)}
          className={`rounded-full border px-5 py-2.5 font-display text-base transition ${
            value === v ? "border-crimson bg-crimson text-ivory" : "border-gold/50 bg-white/70 text-maroon-deep"
          }`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

const emptyTravel: Travel = { mode: "flight", from: "", arrivalDate: "", arrivalTime: "", number: "", departureDate: "", departureTime: "", pickup: null };

function TravelForm({ initial, onSave, onLater }: { initial: Travel | null; onSave: (t: Travel) => void; onLater: () => void }) {
  const [t, setT] = useState<Travel>(initial ?? emptyTravel);
  const set = (patch: Partial<Travel>) => setT((prev) => ({ ...prev, ...patch }));
  const numbered = t.mode === "flight" || t.mode === "train";
  const pickupAsked = t.mode !== "car";
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({ ...t, number: numbered ? t.number.trim() : "", pickup: pickupAsked ? t.pickup : null, from: t.from.trim() });
  };
  return (
    <form onSubmit={submit} className="space-y-6">
      <div>
        <span className={label}>{copy.travel.mode}</span>
        <Choice<TravelMode> value={t.mode} options={Object.entries(copy.travel.modes) as [TravelMode, string][]} onChange={(mode) => set({ mode })} />
      </div>
      <label className="block">
        <span className={label}>{copy.travel.from}</span>
        <input className={field} value={t.from} onChange={(e) => set({ from: e.target.value })} placeholder={copy.travel.fromPlaceholder} autoComplete="address-level2" maxLength={60} />
      </label>
      <fieldset>
        <legend className={label}>{copy.travel.arrival}</legend>
        <div className="grid grid-cols-[3fr_2fr] gap-2">
          <input type="date" aria-label={`${copy.travel.arrival} date`} className={field} value={t.arrivalDate} min={copy.arrivalDates.min} max={copy.arrivalDates.max} onChange={(e) => set({ arrivalDate: e.target.value })} />
          <input type="time" aria-label={`${copy.travel.arrival} time`} className={field} value={t.arrivalTime} onChange={(e) => set({ arrivalTime: e.target.value })} />
        </div>
      </fieldset>
      {numbered && (
        <label className="block">
          <span className={label}>{copy.travel.number[t.mode as "flight" | "train"]}</span>
          <input className={`${field} uppercase`} value={t.number} onChange={(e) => set({ number: e.target.value })} maxLength={20} autoCapitalize="characters" />
        </label>
      )}
      <fieldset>
        <legend className={label}>{copy.travel.departure}</legend>
        <div className="grid grid-cols-[3fr_2fr] gap-2">
          <input type="date" aria-label={`${copy.travel.departure} date`} className={field} value={t.departureDate} min={copy.departureDates.min} max={copy.departureDates.max} onChange={(e) => set({ departureDate: e.target.value })} />
          <input type="time" aria-label={`${copy.travel.departure} time`} className={field} value={t.departureTime} onChange={(e) => set({ departureTime: e.target.value })} />
        </div>
      </fieldset>
      {pickupAsked && (
        <div>
          <span className={label}>{copy.travel.pickup}</span>
          <Choice<"yes" | "no">
            value={t.pickup === null ? null : t.pickup ? "yes" : "no"}
            options={[
              ["yes", copy.travel.yes],
              ["no", copy.travel.no],
            ]}
            onChange={(v) => set({ pickup: v === "yes" })}
          />
        </div>
      )}
      <div className="pt-2">
        <button type="submit" className={primaryBtn}>
          {copy.travel.save}
        </button>
        <button type="button" onClick={onLater} className={linkBtn}>
          {copy.travel.later}
        </button>
      </div>
    </form>
  );
}

function CompanionsForm({ initial, onSave }: { initial: Companion[]; onSave: (c: Companion[]) => void }) {
  const [list, setList] = useState<Companion[]>(initial);
  const update = (i: number, patch: Partial<Companion>) => setList((l) => l.map((c, k) => (k === i ? { ...c, ...patch } : c)));
  const named = list.map((c) => ({ name: c.name.trim(), relation: c.relation.trim() })).filter((c) => c.name);
  return (
    <div className="space-y-4">
      <datalist id="rsvp-relations">
        {copy.companions.relations.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      {list.map((c, i) => (
        <div key={i} className="relative rounded-[22px] border border-gold/40 bg-white/60 p-4 pr-12">
          <input className={field} value={c.name} onChange={(e) => update(i, { name: e.target.value })} placeholder={copy.companions.name} aria-label={copy.companions.name} maxLength={60} />
          <input
            className={`${field} mt-2`}
            value={c.relation}
            onChange={(e) => update(i, { relation: e.target.value })}
            placeholder={copy.companions.relation}
            aria-label={copy.companions.relation}
            list="rsvp-relations"
            maxLength={30}
          />
          <button
            type="button"
            onClick={() => setList((l) => l.filter((_, k) => k !== i))}
            aria-label={`Remove ${c.name || "this person"}`}
            className="absolute right-2 top-2 grid size-10 place-items-center rounded-full text-2xl leading-none text-maroon/60"
          >
            ×
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setList((l) => [...l, { name: "", relation: "" }])}
        className="w-full rounded-full border border-dashed border-maroon/50 px-6 py-4 font-display text-lg text-maroon"
      >
        + {copy.companions.add}
      </button>
      <div className="pt-2">
        {named.length > 0 ? (
          <button type="button" onClick={() => onSave(named)} className={primaryBtn}>
            {copy.companions.save}
          </button>
        ) : (
          <button type="button" onClick={() => onSave([])} className={linkBtn}>
            {copy.companions.skip}
          </button>
        )}
      </div>
    </div>
  );
}

function StepTitle({ eyebrow, title, body }: { eyebrow?: string; title: ReactNode; body?: string }) {
  return (
    <header className="mb-7">
      {eyebrow && <p className="eyebrow text-maroon/60">{eyebrow}</p>}
      <h2 className="mt-2 font-display text-[2rem] font-semibold leading-tight text-maroon-deep">{title}</h2>
      {body && <p className="mt-2 font-display text-lg leading-snug text-maroon/75">{body}</p>}
    </header>
  );
}

/**
 * The guest's RSVP, one question at a time, over the invitation: who they are, anyone coming along, then their
 * own page with the answer, a Change link and the details the families need (travel, family coming, room
 * number). Every step saves the whole answer to the family's sheet and to the phone.
 */
function RsvpFlow({
  start,
  saved,
  onSaved,
  onClose,
}: {
  start: { step: Step; draft: GuestRsvp };
  saved: SavedRsvp | null;
  onSaved: (s: SavedRsvp) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>(start.step);
  const [draft, setDraft] = useState<GuestRsvp>(start.draft);
  const [error, setError] = useState<RsvpErrorCode | "name" | "phone" | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const savedRef = useRef(saved);
  savedRef.current = saved;

  // the page underneath stays put while the flow is open; focus starts on the way back
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [step]);

  // the family types room numbers into the sheet; the guest's page picks up the latest whenever it opens
  useEffect(() => {
    const current = savedRef.current;
    if (step !== "hub" || !current) return;
    let live = true;
    refreshRoom(current)
      .then((next) => live && next !== current && onSaved(next))
      .catch(() => undefined); // offline: the last known room stays on screen
    return () => {
      live = false;
    };
  }, [step, onSaved]);

  const save = async (next: GuestRsvp, from: Step, after: Step) => {
    setDraft(next);
    setError(null);
    setStep("saving");
    try {
      onSaved(await saveRsvp(next, saved?.token ?? "", saved?.room ?? ""));
      setStep(after);
    } catch (e) {
      setError(e instanceof RsvpError ? e.code : "offline");
      setStep(from);
    }
  };

  const errorText = error && (error === "invalid" ? copy.errors.offline : copy.errors[error]);
  const errorLine = errorText && (
    <p role="alert" className="mt-3 rounded-2xl bg-crimson/10 px-4 py-3 font-display text-base leading-snug text-maroon-deep">
      {errorText}
    </p>
  );

  let body: ReactNode;
  if (step === "saving") {
    body = (
      <div className="flex min-h-[60svh] flex-col items-center justify-center text-center">
        <span aria-hidden="true" className="font-swash text-6xl text-maroon [animation:halo-breathe_1.2s_ease-in-out_infinite_alternate]">
          K
        </span>
        <p className="mt-4 font-display text-lg text-maroon/75" role="status">
          {copy.saving}
        </p>
      </div>
    );
  } else if (step === "who") {
    const submit = (e: FormEvent) => {
      e.preventDefault();
      const name = draft.name.trim().replace(/\s+/g, " ");
      const phone = normalisePhone(draft.phone);
      if (!name) return setError("name");
      if (!phone) return setError("phone");
      save({ ...draft, name, phone }, "who", draft.status === "declined" ? "hub" : "companions");
    };
    body = (
      <form onSubmit={submit} noValidate>
        <StepTitle
          eyebrow={copy.who.eyebrow}
          title={
            <span className="font-swash text-[2.6rem] font-normal">
              {couple.groom} &amp; {couple.bride}
            </span>
          }
          body={copy.who.question}
        />
        <label className="block">
          <span className={label}>{copy.who.name}</span>
          <input className={field} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoComplete="name" maxLength={80} autoFocus />
        </label>
        <label className="mt-5 block">
          <span className={label}>{copy.who.phone}</span>
          <input
            className={field}
            value={draft.phone}
            onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            maxLength={16}
          />
          <span className="mt-2 block font-display text-[0.95rem] text-maroon/60">{copy.who.phoneHint}</span>
        </label>
        {errorLine}
        <button type="submit" className={`${primaryBtn} mt-8`}>
          {copy.who.next}
        </button>
      </form>
    );
  } else if (step === "companions") {
    body = (
      <>
        <StepTitle title={copy.companions.question} body={copy.companions.body} />
        <CompanionsForm
          initial={draft.companions}
          onSave={(companions) =>
            companions.length || saved?.rsvp.companions.length ? save({ ...draft, companions }, "companions", "hub") : setStep("hub")
          }
        />
        {errorLine}
      </>
    );
  } else if (step === "travel") {
    body = (
      <>
        <StepTitle title={copy.travel.question} body={copy.travel.body} />
        <TravelForm initial={draft.travel} onSave={(travel) => save({ ...draft, travel }, "travel", "hub")} onLater={() => setStep("hub")} />
        {errorLine}
      </>
    );
  } else if (step === "status") {
    const options: RsvpStatus[] = ["attending", "tentative", "declined"];
    body = (
      <>
        <StepTitle title={copy.change.question} body={copy.change.hint} />
        <div className="space-y-3">
          {options.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => (s === draft.status ? setStep("hub") : save({ ...draft, status: s }, "status", "hub"))}
              className={`w-full rounded-[18px] border bg-white/75 px-5 py-4 text-left font-display text-xl transition ${
                s === draft.status ? "border-maroon-deep text-maroon-deep" : "border-gold/40 text-maroon-deep/85"
              }`}
            >
              {copy.status[s]}
            </button>
          ))}
        </div>
        {errorLine}
      </>
    );
  } else {
    const r = saved?.rsvp ?? draft;
    const t = r.travel;
    const travelLine = t ? [copy.travel.modes[t.mode], t.from && `from ${t.from}`, t.arrivalDate && `arriving ${t.arrivalDate.slice(5).split("-").reverse().join("/")}`].filter(Boolean).join(", ") : copy.hub.travel.empty;
    body = (
      <>
        <StepTitle title={`You're all set, ${firstName(r.name)}!`} />
        <div className="flex items-center justify-between rounded-[22px] border border-gold/40 bg-white/75 p-5 shadow-[0_14px_30px_-24px_rgba(60,20,10,0.6)]">
          <div>
            <p className="eyebrow text-maroon/60">{copy.hub.yourRsvp}</p>
            <p className="mt-1 font-display text-2xl font-semibold text-maroon-deep">{copy.status[r.status]}</p>
          </div>
          <button type="button" onClick={() => setStep("status")} className="font-display text-lg text-maroon underline underline-offset-4">
            {copy.hub.change}
          </button>
        </div>
        {r.status === "declined" ? (
          <p className="mt-6 font-display text-lg leading-snug text-maroon/75">{copy.hub.declined}</p>
        ) : (
          <>
            <h3 className="mt-9 font-display text-2xl font-semibold text-maroon-deep">{copy.hub.before}</h3>
            <p className="mt-1 font-display text-lg leading-snug text-maroon/75">{copy.hub.beforeBody}</p>
            <div className="mt-5 space-y-3">
              <TaskCard icon="travel" title={copy.hub.travel.title} body={travelLine} action={t ? copy.hub.travel.edit : copy.hub.travel.add} onClick={() => setStep("travel")} />
              <TaskCard
                icon="people"
                title={copy.hub.people.title}
                body={r.companions.length ? r.companions.map((c) => c.name).join(", ") : copy.hub.people.empty}
                action={r.companions.length ? copy.hub.people.edit : copy.hub.people.add}
                onClick={() => setStep("companions")}
              />
              <TaskCard
                icon="room"
                title={copy.hub.room.title}
                body={saved?.room ? `${copy.hub.room.assigned}: ${saved.room}` : copy.hub.room.empty}
                action={copy.hub.room.view}
                onClick={() => saved && refreshRoom(saved).then(onSaved).catch(() => setError("offline"))}
              />
              <TaskCard
                icon="info"
                title={copy.hub.info.title}
                body={copy.hub.info.body}
                action={copy.hub.info.view}
                onClick={() => {
                  onClose();
                  window.setTimeout(() => document.getElementById("itinerary")?.scrollIntoView({ behavior: "smooth" }), 50);
                }}
              />
            </div>
            {errorLine}
          </>
        )}
      </>
    );
  }

  const canGoBack = step === "travel" || step === "companions" || step === "status";
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={copy.question} className="fixed inset-0 z-[90] bg-ivory [animation:fade-in_0.3s_ease_both]">
      <div ref={scrollRef} className="h-full overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full max-w-md flex-col px-6 pb-16 pt-6">
          <button
            ref={closeRef}
            type="button"
            onClick={() => (canGoBack && saved ? setStep("hub") : onClose())}
            className="eyebrow mb-8 self-start rounded-md py-2 text-maroon/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            ← {canGoBack && saved ? copy.hub.yourRsvp : copy.hub.back}
          </button>
          <div key={step} className="animate-rise">
            {body}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/**
 * The RSVP card on the invitation: "Will you join us?" with slide to say yes and the two other answers. Once a
 * guest has answered, it greets them and opens their RSVP page instead. A build without the sheet's address
 * (VITE_RSVP_URL) leaves the card out entirely; the development server still shows it.
 */
export function RsvpSection({ side }: { side: Side }) {
  const [saved, setSaved] = useState<SavedRsvp | null>(loadSavedRsvp);
  const [flow, setFlow] = useState<{ step: Step; draft: GuestRsvp } | null>(null);

  if (!rsvpConnected && import.meta.env.PROD) return null;

  const begin = (status: RsvpStatus) =>
    setFlow({ step: "who", draft: { name: "", phone: "", side, status, companions: [], travel: null } });
  const openHub = () => saved && setFlow({ step: "hub", draft: saved.rsvp });

  return (
    <section aria-label="RSVP" className="relative z-10 px-6 pb-20 pt-10 sm:pb-28">
      <Reveal className="mx-auto w-full max-w-md">
        <div className="relative overflow-hidden rounded-[30px] border border-champagne/40 bg-[radial-gradient(ellipse_90%_70%_at_50%_0%,#7a1a20,transparent_70%),linear-gradient(170deg,var(--crimson),var(--wine))] px-6 pb-7 pt-8 text-ivory shadow-[0_30px_60px_-30px_rgba(40,0,8,0.8)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-[24px] border border-champagne/20" />
          {saved ? (
            <div className="relative text-center">
              <p className="eyebrow text-champagne">{copy.hub.yourRsvp}</p>
              <h2 className="mt-3 font-display text-[2rem] italic leading-tight">You're all set, {firstName(saved.rsvp.name)}!</h2>
              <p className="mt-2 font-display text-lg text-champagne-soft">{copy.status[saved.rsvp.status]}</p>
              <button
                type="button"
                onClick={openHub}
                className="mt-6 w-full rounded-full bg-[linear-gradient(160deg,#f2dda6,var(--champagne)_45%,var(--gold-muted))] px-6 py-4 font-display text-lg font-semibold text-wine"
              >
                View your RSVP →
              </button>
            </div>
          ) : (
            <div className="relative">
              <p className="eyebrow text-champagne">{copy.eyebrow}</p>
              <h2 className="mt-3 font-display text-[2.3rem] italic leading-tight">{copy.question}</h2>
              <p className="mt-2 font-display text-lg leading-snug text-champagne-soft">{copy.invite}</p>
              <div className="mt-6">
                <SlideToConfirm onConfirm={() => begin("attending")} />
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                {(["declined", "tentative"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => begin(s)}
                    className="rounded-full border border-champagne/45 px-4 py-3 font-display text-base text-ivory transition hover:bg-ivory/10"
                  >
                    {s === "declined" ? copy.decline : copy.tentative}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </Reveal>
      {flow && <RsvpFlow start={flow} saved={saved} onSaved={setSaved} onClose={() => setFlow(null)} />}
    </section>
  );
}
