import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { couple, rsvpCopy as copy } from "../content";
import { api, inviteFromUrl, rsvpConnected, type ApiError, type ApiReply, type GuestInfo, type SavedAnswer } from "../rsvp";
import { DATE_RANGE, RSVP_FIELDS, mask, type FieldDef } from "../rsvp-schema";
import { Reveal } from "./Reveal";

export const primaryBtn =
  "w-full rounded-full bg-crimson px-6 py-4 font-display text-lg font-semibold text-ivory shadow-[0_12px_24px_-14px_rgba(40,0,8,0.8)] transition active:scale-[0.98] disabled:opacity-50";
export const linkBtn = "mx-auto block py-3 font-display text-base text-maroon underline decoration-gold/60 underline-offset-4 disabled:no-underline disabled:opacity-50";
const field =
  "w-full rounded-2xl border border-gold/50 bg-white/70 px-4 py-3.5 font-display text-lg text-maroon-deep placeholder:text-maroon/40 focus:border-maroon focus:outline-none focus:ring-2 focus:ring-gold/40";
const label = "eyebrow mb-2 block text-maroon/70";

export const errorText = (e: ApiError) => copy.errors[e];

export function ErrorLine({ error }: { error: string }) {
  return error ? (
    <p role="alert" className="mt-4 rounded-2xl bg-crimson/10 px-4 py-3 font-display text-base leading-snug text-maroon-deep">
      {error}
    </p>
  ) : null;
}

export function StepTitle({ eyebrow, title, body }: { eyebrow?: string; title: ReactNode; body?: string }) {
  return (
    <header className="mb-7">
      {eyebrow && <p className="eyebrow text-maroon/60">{eyebrow}</p>}
      <h2 className="mt-2 font-display text-[2rem] font-semibold leading-tight text-maroon-deep">{title}</h2>
      {body && <p className="mt-2 font-display text-lg leading-snug text-maroon/75">{body}</p>}
    </header>
  );
}

/** A full-screen sheet over the invitation; the page underneath stays put while it is open. */
export function Overlay({ label: name, back, onBack, children }: { label: string; back: string; onBack: () => void; children: ReactNode }) {
  const backRef = useRef<HTMLButtonElement>(null);
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;
  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    backRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onBackRef.current();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label={name} className="fixed inset-0 z-[90] bg-ivory [animation:fade-in_0.3s_ease_both]">
      <div className="h-full overflow-y-auto overscroll-contain">
        <div className="mx-auto flex min-h-full max-w-md flex-col px-6 pb-16 pt-6">
          <button
            ref={backRef}
            type="button"
            onClick={onBack}
            className="eyebrow mb-8 self-start rounded-md py-2 text-maroon/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold"
          >
            ← {back}
          </button>
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}

export function Busy() {
  return (
    <div className="flex min-h-[50svh] flex-col items-center justify-center text-center" role="status">
      <span aria-hidden="true" className="font-swash text-6xl text-maroon [animation:halo-breathe_1.2s_ease-in-out_infinite_alternate]">
        K
      </span>
      <p className="mt-4 font-display text-lg text-maroon/75">{copy.saving}</p>
    </div>
  );
}

/**
 * Mobile number, then the 6-digit code. The server answers the same whether or not the number is on the list, so
 * the screen does too. A new code can be asked for after 30 seconds.
 */
export function OtpLogin({
  eyebrow,
  title,
  body,
  notice,
  request,
  verify,
}: {
  eyebrow?: string;
  title: string;
  body: string;
  /** shown above the number, e.g. "please verify again" */
  notice?: string;
  request: (phone: string) => Promise<ApiReply<{ resendIn: number }>>;
  verify: (phone: string, code: string) => Promise<ApiReply<object>>;
}) {
  const [stage, setStage] = useState<"phone" | "code">("phone");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const id = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(id);
  }, [wait]);

  const send = async () => {
    setBusy(true);
    setError("");
    const reply = await request(phone);
    setBusy(false);
    if (reply.ok) {
      setStage("code");
      setCode("");
      setWait(reply.resendIn);
    } else {
      if (reply.retryAfter && reply.error === "too_soon") setWait(reply.retryAfter);
      setError(errorText(reply.error));
      if (reply.error === "too_soon") setStage("code");
    }
  };

  const check = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError(errorText("invalid_code"));
    setBusy(true);
    setError("");
    const reply = await verify(phone, code);
    setBusy(false);
    if (!reply.ok) setError(errorText(reply.error));
  };

  if (stage === "phone") {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        noValidate
      >
        <StepTitle eyebrow={eyebrow} title={title} body={body} />
        {notice && <p className="mb-5 rounded-2xl bg-gold/15 px-4 py-3 font-display text-base text-maroon-deep">{notice}</p>}
        <label className="block">
          <span className={label}>{copy.phone.label}</span>
          <input className={field} value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel-national" maxLength={16} autoFocus />
        </label>
        <ErrorLine error={error} />
        <button type="submit" disabled={busy} className={`${primaryBtn} mt-8`}>
          {copy.phone.send}
        </button>
      </form>
    );
  }
  return (
    <form onSubmit={check} noValidate>
      <StepTitle title={copy.code.title} body={copy.code.body} />
      <label className="block">
        <span className={label}>{copy.code.label}</span>
        <input
          className={`${field} text-center text-2xl tracking-[0.5em]`}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
        />
      </label>
      <ErrorLine error={error} />
      <button type="submit" disabled={busy} className={`${primaryBtn} mt-8`}>
        {copy.code.verify}
      </button>
      <button type="button" disabled={busy || wait > 0} onClick={send} className={`${linkBtn} mt-2`}>
        {wait > 0 ? copy.code.resendIn(wait) : copy.code.resend}
      </button>
      <button
        type="button"
        onClick={() => {
          setStage("phone");
          setError("");
        }}
        className={linkBtn}
      >
        {copy.code.changeNumber}
      </button>
    </form>
  );
}

/** Pills in a row; one tap chooses. */
function Choice({ value, options, onChange, name }: { value: string; options: readonly string[]; onChange: (v: string) => void; name: string }) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={value === o}
          onClick={() => onChange(o)}
          className={`min-w-12 rounded-full border px-5 py-2.5 font-display text-base transition ${
            value === o ? "border-crimson bg-crimson text-ivory" : "border-gold/50 bg-white/70 text-maroon-deep"
          }`}
        >
          {o}
        </button>
      ))}
    </div>
  );
}

const parsePeople = (text: string) =>
  text
    .split("\n")
    .filter(Boolean)
    .map((line) => {
      const m = /^(.*?)(?: \((.*)\))?$/.exec(line)!;
      return { name: m[1], relation: m[2] ?? "" };
    });
const joinPeople = (list: { name: string; relation: string }[]) =>
  list
    .filter((p) => p.name.trim())
    .map((p) => (p.relation.trim() ? `${p.name.trim()} (${p.relation.trim()})` : p.name.trim()))
    .join("\n");

function PeopleInput({ value, onChange, max }: { value: string; onChange: (v: string) => void; max: number }) {
  const [list, setList] = useState(() => parsePeople(value));
  const update = (next: { name: string; relation: string }[]) => {
    setList(next);
    onChange(joinPeople(next));
  };
  return (
    <div className="space-y-3">
      {list.map((p, i) => (
        <div key={i} className="relative grid grid-cols-[3fr_2fr] gap-2 pr-10">
          <input className={field} value={p.name} placeholder={copy.details.personName} aria-label={copy.details.personName} maxLength={60} onChange={(e) => update(list.map((q, k) => (k === i ? { ...q, name: e.target.value } : q)))} />
          <input className={field} value={p.relation} placeholder={copy.details.personRelation} aria-label={copy.details.personRelation} maxLength={30} onChange={(e) => update(list.map((q, k) => (k === i ? { ...q, relation: e.target.value } : q)))} />
          <button type="button" aria-label={`Remove ${p.name || "this person"}`} onClick={() => update(list.filter((_, k) => k !== i))} className="absolute right-0 top-2 grid size-10 place-items-center text-2xl text-maroon/60">
            ×
          </button>
        </div>
      ))}
      {list.length < max && (
        <button type="button" onClick={() => setList([...list, { name: "", relation: "" }])} className="w-full rounded-full border border-dashed border-maroon/50 px-6 py-3 font-display text-lg text-maroon">
          + {copy.details.addPerson}
        </button>
      )}
    </div>
  );
}

const asked = (f: FieldDef, fields: Record<string, string>) => !f.when || f.when.in.includes(fields[f.when.field] ?? "");

function FieldInput({ f, value, onChange, maxGuests, saved }: { f: FieldDef; value: string; onChange: (v: string) => void; maxGuests: number; saved?: string }) {
  if (f.type === "count") return <Choice name={f.label} value={value} options={Array.from({ length: maxGuests }, (_, i) => String(i + 1))} onChange={onChange} />;
  if (f.type === "choice") return <Choice name={f.label} value={value} options={f.options ?? []} onChange={onChange} />;
  if (f.type === "yesno") return <Choice name={f.label} value={value} options={["Yes", "No"]} onChange={onChange} />;
  if (f.type === "people") return <PeopleInput value={value} onChange={onChange} max={maxGuests} />;
  if (f.type === "date") return <input type="date" aria-label={f.label} className={field} value={value} min={DATE_RANGE.min} max={DATE_RANGE.max} onChange={(e) => onChange(e.target.value)} />;
  if (f.type === "time") return <input type="time" aria-label={f.label} className={field} value={value} onChange={(e) => onChange(e.target.value)} />;
  return (
    <input
      className={`${field} ${f.sensitive ? "uppercase" : ""}`}
      aria-label={f.label}
      value={value}
      maxLength={f.maxLength}
      placeholder={saved ? copy.details.keep(saved) : f.placeholder}
      autoComplete="off"
      onChange={(e) => onChange(f.sensitive ? e.target.value.toUpperCase() : e.target.value)}
    />
  );
}

function Consent() {
  return (
    <aside className="mb-7 rounded-[18px] border border-gold/40 bg-white/60 px-4 py-3">
      <p className="eyebrow text-maroon/70">{copy.consent.title}</p>
      <ul className="mt-2 space-y-1 font-display text-[0.95rem] leading-snug text-maroon/80">
        {copy.consent.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
    </aside>
  );
}

type Step = "login" | "attend" | "details" | "review" | "busy" | "done";

/** The guest's RSVP, one step at a time: verify, attending, details, review, confirmation. */
function RsvpFlow({ invite, onClose }: { invite: string; onClose: () => void }) {
  const [step, setStep] = useState<Step>("login");
  const [notice, setNotice] = useState("");
  const [session, setSession] = useState("");
  const [guest, setGuest] = useState<GuestInfo | null>(null);
  const [saved, setSaved] = useState<SavedAnswer | null>(null);
  const [attending, setAttending] = useState(true);
  const [fields, setFields] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [smsSent, setSmsSent] = useState(false);

  /** Any "session expired" sends the guest back to verify their number again. */
  const expired = () => {
    setSession("");
    setNotice(copy.errors.session_expired);
    setStep("login");
  };

  const load = async (s: string) => {
    setStep("busy");
    const reply = await api<{ guest: GuestInfo; response: SavedAnswer | null }>("rsvp.get", { invite, session: s });
    if (!reply.ok) return reply.error === "session_expired" ? expired() : (setError(errorText(reply.error)), setStep("login"));
    setGuest(reply.guest);
    setSaved(reply.response);
    setAttending(reply.response?.attending ?? true);
    setFields(reply.response?.fields ?? {});
    setStep(reply.response ? "done" : "attend");
  };

  const submit = async () => {
    setStep("busy");
    setError("");
    const answer = {
      attending,
      fields: attending ? Object.fromEntries(RSVP_FIELDS.filter((f) => asked(f, fields) && fields[f.name]).map((f) => [f.name, fields[f.name]])) : {},
      keep: Object.keys(saved?.masked ?? {}).filter((k) => !fields[k]),
    };
    const reply = await api<{ response: SavedAnswer; smsSent: boolean }>("rsvp.submit", { invite, session, answer });
    if (!reply.ok) {
      if (reply.error === "session_expired") return expired();
      setError(errorText(reply.error));
      return setStep("review");
    }
    setSaved(reply.response);
    setFields(reply.response.fields);
    setSmsSent(reply.smsSent);
    setStep("done");
  };

  const set = (name: string, value: string) => setFields((prev) => ({ ...prev, [name]: value }));
  const first = guest?.name.split(/\s+/)[0] ?? "";
  const shown = (f: FieldDef) => (f.sensitive ? (fields[f.name] ? mask(fields[f.name]) : saved?.masked[f.name] ?? "") : fields[f.name] ?? "");

  let body: ReactNode;
  if (step === "busy") body = <Busy />;
  else if (step === "login")
    body = (
      <>
        <OtpLogin
          eyebrow={`${couple.groom} & ${couple.bride}`}
          title={copy.phone.title}
          body={copy.phone.body}
          notice={notice}
          request={(phone) => api("otp.request", { invite, phone })}
          verify={async (phone, code) => {
            const reply = await api<{ session: string }>("otp.verify", { invite, phone, code });
            if (reply.ok) {
              setSession(reply.session);
              setNotice("");
              load(reply.session);
            }
            return reply;
          }}
        />
        <ErrorLine error={error} />
      </>
    );
  else if (step === "attend")
    body = (
      <>
        <StepTitle title={copy.attend.title(first)} />
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              setAttending(true);
              setStep("details");
            }}
            className={primaryBtn}
          >
            {copy.attend.yes}
          </button>
          <button
            type="button"
            onClick={() => {
              setAttending(false);
              setStep("review");
            }}
            className="w-full rounded-full border border-maroon/50 px-6 py-4 font-display text-lg text-maroon-deep"
          >
            {copy.attend.no}
          </button>
        </div>
      </>
    );
  else if (step === "details")
    body = (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const missing = RSVP_FIELDS.find((f) => f.required && !fields[f.name]);
          if (missing) return setError(`Please choose: ${missing.label}`);
          setError("");
          setStep("review");
        }}
        noValidate
      >
        <StepTitle title={copy.details.title} />
        <Consent />
        <div className="space-y-6">
          {RSVP_FIELDS.filter((f) => asked(f, fields)).map((f) => (
            <div key={f.name}>
              <span className={label}>
                {f.label}
                {f.required ? " *" : ""}
              </span>
              <FieldInput f={f} value={fields[f.name] ?? ""} onChange={(v) => set(f.name, v)} maxGuests={guest?.maxGuests ?? 1} saved={saved?.masked[f.name]} />
            </div>
          ))}
        </div>
        <ErrorLine error={error} />
        <button type="submit" className={`${primaryBtn} mt-8`}>
          {copy.details.next}
        </button>
      </form>
    );
  else if (step === "review")
    body = (
      <>
        <StepTitle title={copy.review.title} />
        <dl className="divide-y divide-gold/30 rounded-[22px] border border-gold/40 bg-white/75 px-5">
          <div className="flex justify-between gap-4 py-3">
            <dt className="font-display text-maroon/70">{copy.review.attending}</dt>
            <dd className="text-right font-display font-semibold text-maroon-deep">{attending ? copy.review.yes : copy.review.no}</dd>
          </div>
          {attending &&
            RSVP_FIELDS.filter((f) => asked(f, fields) && shown(f)).map((f) => (
              <div key={f.name} className="flex justify-between gap-4 py-3">
                <dt className="font-display text-maroon/70">{f.label}</dt>
                <dd className="whitespace-pre-line text-right font-display font-semibold text-maroon-deep">{shown(f)}</dd>
              </div>
            ))}
        </dl>
        {attending && <p className="mt-4 font-display text-[0.95rem] leading-snug text-maroon/70">{copy.consent.lines[2]}</p>}
        <ErrorLine error={error} />
        <button type="button" onClick={submit} className={`${primaryBtn} mt-8`}>
          {copy.review.submit}
        </button>
        <button type="button" onClick={() => setStep(attending ? "details" : "attend")} className={linkBtn}>
          {copy.review.edit}
        </button>
      </>
    );
  else
    body = (
      <>
        <StepTitle title={copy.done.title} body={saved?.attending ? copy.done.yes : copy.done.no} />
        {smsSent && <p className="font-display text-lg text-maroon/75">{copy.done.sms}</p>}
        {guest?.room && (
          <div className="mt-6 rounded-[22px] border border-gold/40 bg-white/75 p-5">
            <p className="eyebrow text-maroon/60">{copy.done.room}</p>
            <p className="mt-1 font-display text-2xl font-semibold text-maroon-deep">{guest.room}</p>
          </div>
        )}
        <button type="button" onClick={() => setStep("attend")} className={`${primaryBtn} mt-8`}>
          {copy.done.change}
        </button>
        <button type="button" onClick={onClose} className={linkBtn}>
          {copy.done.close}
        </button>
      </>
    );

  return (
    <Overlay label={copy.question} back={`${couple.groom} & ${couple.bride}`} onBack={onClose}>
      <div key={step} className="animate-rise">
        {body}
      </div>
    </Overlay>
  );
}

/**
 * The RSVP card on the invitation. With a personal link (#invite=…) it offers "Respond"; without one it says how to
 * respond. A build without the server's address (VITE_RSVP_URL) leaves the card out; the dev server still shows it.
 */
export function RsvpSection() {
  const [invite, setInvite] = useState(inviteFromUrl);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onHash = () => setInvite(inviteFromUrl());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  if (!rsvpConnected && import.meta.env.PROD) return null;

  return (
    <section aria-label="RSVP" className="relative z-10 px-6 pb-20 pt-10 sm:pb-28">
      <Reveal className="mx-auto w-full max-w-md">
        <div className="relative overflow-hidden rounded-[30px] border border-champagne/40 bg-[radial-gradient(ellipse_90%_70%_at_50%_0%,#7a1a20,transparent_70%),linear-gradient(170deg,var(--crimson),var(--wine))] px-6 pb-7 pt-8 text-ivory shadow-[0_30px_60px_-30px_rgba(40,0,8,0.8)]">
          <div aria-hidden="true" className="pointer-events-none absolute inset-2 rounded-[24px] border border-champagne/20" />
          <div className="relative">
            <p className="eyebrow text-champagne">{copy.eyebrow}</p>
            <h2 className="mt-3 font-display text-[2.3rem] italic leading-tight">{copy.question}</h2>
            <p className="mt-2 font-display text-lg leading-snug text-champagne-soft">{invite ? copy.invite : copy.noLink}</p>
            {invite && (
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="mt-6 w-full rounded-full bg-[linear-gradient(160deg,#f2dda6,var(--champagne)_45%,var(--gold-muted))] px-6 py-4 font-display text-lg font-semibold text-wine"
              >
                {copy.respond} →
              </button>
            )}
          </div>
        </div>
      </Reveal>
      {open && invite && <RsvpFlow invite={invite} onClose={() => setOpen(false)} />}
    </section>
  );
}
