import { useState } from "react";
import { rsvpCopy as copy } from "../content";
import { api } from "../rsvp";
import { RSVP_FIELDS } from "../rsvp-schema";
import { Busy, ErrorLine, OtpLogin, Overlay, StepTitle, errorText, linkBtn } from "./Rsvp";

interface Row {
  id: string;
  name: string;
  side: string;
  status: "attending" | "declined" | "pending";
  guests: number;
  meal: string;
}
interface Totals {
  invitations: number;
  attending: number;
  declined: number;
  pending: number;
  guests: number;
  meals: Record<string, number>;
}
interface Details {
  name: string;
  room: string;
  response: { attending: boolean; fields: Record<string, string>; sensitive: string[] } | null;
}

const STATUS = { attending: "Coming", declined: "Not coming", pending: "Waiting" };

/**
 * The families' view (#host): sign in with a host number, then names, attendance and counts. Details open per
 * guest; sensitive fields need the host's separate permission. The server records every view in the audit log.
 */
export function HostView({ onClose }: { onClose: () => void }) {
  const [session, setSession] = useState("");
  const [canSensitive, setCanSensitive] = useState(false);
  const [list, setList] = useState<{ rows: Row[]; totals: Totals } | null>(null);
  const [open, setOpen] = useState<{ id: string; details: Details | null; sensitive: Record<string, string> | null } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const signOut = (why = "") => {
    setSession("");
    setList(null);
    setOpen(null);
    setNotice(why);
  };

  const loadList = async (s: string) => {
    const reply = await api<{ rows: Row[]; totals: Totals; canViewSensitive: boolean }>("host.list", { session: s });
    if (!reply.ok) return reply.error === "session_expired" ? signOut(copy.errors.session_expired) : setError(errorText(reply.error));
    setList(reply);
    setCanSensitive(reply.canViewSensitive);
  };

  const openRow = async (id: string) => {
    setOpen({ id, details: null, sensitive: null });
    setError("");
    const reply = await api<Details>("host.details", { session, id });
    if (!reply.ok) return reply.error === "session_expired" ? signOut(copy.errors.session_expired) : setError(errorText(reply.error));
    setOpen({ id, details: reply, sensitive: null });
  };

  const showSensitive = async () => {
    if (!open) return;
    const reply = await api<{ values: Record<string, string> }>("host.sensitive", { session, id: open.id });
    if (!reply.ok) return reply.error === "session_expired" ? signOut(copy.errors.session_expired) : setError(errorText(reply.error));
    setOpen({ ...open, sensitive: reply.values });
  };

  let body;
  if (!session) {
    body = (
      <OtpLogin
        eyebrow={copy.host.title}
        title={copy.host.title}
        body={copy.host.body}
        notice={notice}
        request={(phone) => api("host.otp.request", { phone })}
        verify={async (phone, code) => {
          const reply = await api<{ session: string; canViewSensitive: boolean }>("host.otp.verify", { phone, code });
          if (reply.ok) {
            setSession(reply.session);
            setNotice("");
            loadList(reply.session);
          }
          return reply;
        }}
      />
    );
  } else if (open) {
    const d = open.details;
    body = !d ? (
      <Busy />
    ) : (
      <>
        <StepTitle title={d.name} body={d.room ? `Room ${d.room}` : undefined} />
        {d.response ? (
          <dl className="divide-y divide-gold/30 rounded-[22px] border border-gold/40 bg-white/75 px-5">
            <div className="flex justify-between gap-4 py-3">
              <dt className="font-display text-maroon/70">Attending</dt>
              <dd className="font-display font-semibold text-maroon-deep">{d.response.attending ? "Yes" : "No"}</dd>
            </div>
            {RSVP_FIELDS.filter((f) => !f.sensitive && d.response!.fields[f.name]).map((f) => (
              <div key={f.name} className="flex justify-between gap-4 py-3">
                <dt className="font-display text-maroon/70">{f.label}</dt>
                <dd className="whitespace-pre-line text-right font-display font-semibold text-maroon-deep">{d.response!.fields[f.name]}</dd>
              </div>
            ))}
            {open.sensitive &&
              RSVP_FIELDS.filter((f) => f.sensitive && open.sensitive![f.name]).map((f) => (
                <div key={f.name} className="flex justify-between gap-4 py-3">
                  <dt className="font-display text-maroon/70">{f.label}</dt>
                  <dd className="font-display font-semibold text-maroon-deep">{open.sensitive![f.name]}</dd>
                </div>
              ))}
          </dl>
        ) : (
          <p className="font-display text-lg text-maroon/75">No response yet.</p>
        )}
        {canSensitive && d.response && !open.sensitive && (d.response.sensitive.length ? (
          <button type="button" onClick={showSensitive} className={`${linkBtn} mt-4`}>
            {copy.host.showSensitive}
          </button>
        ) : (
          <p className="mt-4 font-display text-base text-maroon/60">{copy.host.noSensitive}</p>
        ))}
        <ErrorLine error={error} />
      </>
    );
  } else if (!list) {
    body = (
      <>
        <Busy />
        <ErrorLine error={error} />
      </>
    );
  } else {
    const t = list.totals;
    body = (
      <>
        <StepTitle title={copy.host.title} />
        <div className="grid grid-cols-3 gap-2 text-center">
          {(["invitations", "attending", "declined", "pending", "guests"] as const).map((k) => (
            <div key={k} className="rounded-2xl border border-gold/40 bg-white/75 px-2 py-3">
              <p className="font-display text-2xl font-semibold text-maroon-deep">{t[k]}</p>
              <p className="eyebrow mt-1 text-[10px] text-maroon/60">{copy.host.totals[k]}</p>
            </div>
          ))}
        </div>
        {Object.keys(t.meals).length > 0 && (
          <p className="mt-4 font-display text-base text-maroon/75">
            Meals: {Object.entries(t.meals).map(([m, n]) => `${m} ${n}`).join(" · ")}
          </p>
        )}
        <ul className="mt-6 divide-y divide-gold/30 rounded-[22px] border border-gold/40 bg-white/75">
          {list.rows.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => openRow(r.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left">
                <span className="min-w-0">
                  <span className="block truncate font-display text-lg font-semibold text-maroon-deep">{r.name}</span>
                  <span className="block font-display text-sm text-maroon/60">
                    {r.side}
                    {r.meal ? ` · ${r.meal}` : ""}
                  </span>
                </span>
                <span className="shrink-0 text-right font-display text-sm text-maroon-deep">
                  {STATUS[r.status]}
                  {r.status === "attending" ? ` · ${r.guests}` : ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => signOut()} className={`${linkBtn} mt-6`}>
          {copy.host.signOut}
        </button>
        <ErrorLine error={error} />
      </>
    );
  }

  return (
    <Overlay label={copy.host.title} back={open ? copy.host.title : "Invitation"} onBack={() => (open ? setOpen(null) : onClose())}>
      {body}
    </Overlay>
  );
}
