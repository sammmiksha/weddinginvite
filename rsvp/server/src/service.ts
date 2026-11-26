// The RSVP server's logic, independent of where it runs: invitation links, SMS codes, sessions, the guest's
// answer, the host view and the deletion of sensitive fields after the event.

import { DATE_RANGE, RSVP_FIELDS, mask, type FieldDef } from "../../../src/rsvp-schema.ts";
import { constantTimeEqual, hmacHex, openField, otpCode, randomToken, sealField, subKey } from "./crypto.ts";
import {
  SmsError,
  type Clock,
  type Host,
  type Invitation,
  type Logger,
  type OtpRecord,
  type Random,
  type Secrets,
  type Sender,
  type SessionRecord,
  type Settings,
  type Store,
  type StoredResponse,
} from "./ports.ts";
import { CONFIRM_TEXT, otpText } from "./sms.ts";

export const OTP_TTL_MS = 5 * 60_000;
export const MAX_ATTEMPTS = 5;
export const LOCK_MS = 15 * 60_000;
export const RESEND_MS = 30_000;
export const CODES_PER_DAY = 5;
export const SESSION_MS = 20 * 60_000;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type ErrorCode =
  | "invalid_link"
  | "invalid_phone"
  | "locked"
  | "too_soon"
  | "daily_limit"
  | "busy"
  | "sms_failed"
  | "invalid_code"
  | "session_expired"
  | "invalid_answer"
  | "forbidden"
  | "not_found"
  | "bad_request"
  | "server";

export type Reply = ({ ok: true } & Record<string, unknown>) | { ok: false; error: ErrorCode; retryAfter?: number };

export interface Deps {
  store: Store;
  clock: Clock;
  random: Random;
  sender: Sender;
  logger: Logger;
  secrets: Secrets;
  settings: Settings;
}

const fail = (error: ErrorCode, retryAfterMs?: number): Reply =>
  retryAfterMs === undefined ? { ok: false, error } : { ok: false, error, retryAfter: Math.ceil(retryAfterMs / 1000) };

/** A 10-digit Indian mobile number from whatever was typed (+91, a leading 0, spaces), or "". */
export function normalisePhone(value: unknown) {
  let d = String(value ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}

/** The India calendar date, which daily limits count by. */
const indiaDay = (ms: number) => new Date(ms + 19_800_000).toISOString().slice(0, 10);

const blankOtp = (): OtpRecord => ({ codeHash: "", expiresAt: 0, used: false, attempts: 0, lockedUntil: 0, lastSentAt: 0, day: "", dayCount: 0 });

/** Whether a field is asked, given the other answers (e.g. the ticket number only for flights and trains). */
const asked = (f: FieldDef, fields: Record<string, string>) => !f.when || f.when.in.includes(fields[f.when.field] ?? "");

/** A new invitation link secret: 256 random bits, base64url. */
export const newInvitationToken = (random: Random) => randomToken(random, 32);

export interface RsvpService {
  /** one request from the invitation or the host view; never throws */
  handle(req: unknown): Reply;
  /** the daily retention and housekeeping job */
  cleanup(): { purged: number; sessions: number };
}

export function createRsvpService({ store, clock, random, sender, logger, secrets, settings }: Deps): RsvpService {
  const kOtp = subKey(secrets.hmacSecret, "otp");
  const kPhone = subKey(secrets.hmacSecret, "phone");
  const kSession = subKey(secrets.hmacSecret, "session");
  const phoneKey = (phone: string) => hmacHex(kPhone, phone);

  const findInvitation = (token: unknown): Invitation | undefined =>
    typeof token === "string" && /^[A-Za-z0-9_-]{22,64}$/.test(token) ? store.invitations.get(token) : undefined;

  /**
   * Issues a code. Every number goes through the same limits and gets the same answer; only a number that is on
   * the list (`listed`) actually receives a text, so the reply never tells anyone who is invited.
   */
  function requestCode(scope: "guest" | "host", bindId: string, phone: string, listed: boolean, quotaKey?: string): Reply {
    const now = clock.now();
    const key = `${scope}:${phoneKey(phone)}`;
    const rec = store.otps.get(key) ?? blankOtp();
    if (rec.lockedUntil > now) return fail("locked", rec.lockedUntil - now);
    if (now - rec.lastSentAt < RESEND_MS) return fail("too_soon", RESEND_MS - (now - rec.lastSentAt));
    const day = indiaDay(now);
    if (rec.day !== day) {
      rec.day = day;
      rec.dayCount = 0;
    }
    if (rec.dayCount >= CODES_PER_DAY) return fail("daily_limit");
    const hourKey = `otp-hour:${Math.floor(now / HOUR_MS)}`;
    const sentThisHour = store.counters.get(hourKey) ?? 0;
    if (sentThisHour >= settings.otpPerHour) return fail("busy");
    if (quotaKey) {
      const used = store.counters.get(quotaKey) ?? 0;
      if (used >= settings.otpPerInvitationPerDay) return fail("daily_limit");
      store.counters.put(quotaKey, used + 1);
    }
    rec.lastSentAt = now;
    rec.dayCount += 1;
    if (!listed) {
      rec.codeHash = "";
      rec.expiresAt = 0;
      store.otps.put(key, rec);
      logger.info("otp_requested", { scope });
      return { ok: true, resendIn: RESEND_MS / 1000 };
    }
    // a new code replaces any earlier one
    const code = otpCode(random);
    rec.codeHash = hmacHex(kOtp, `${scope}|${bindId}|${phone}|${code}`);
    rec.expiresAt = now + OTP_TTL_MS;
    rec.used = false;
    store.otps.put(key, rec);
    store.counters.put(hourKey, sentThisHour + 1);
    try {
      sender.send(phone, otpText(code), "otp");
    } catch (e) {
      logger.error("otp_send_failed", { scope, reason: e instanceof SmsError ? e.reason : "unknown" });
      return fail("sms_failed");
    }
    logger.info("otp_requested", { scope });
    return { ok: true, resendIn: RESEND_MS / 1000 };
  }

  /** Checks a code: single use, five minutes, five wrong tries then a 15-minute lock on that number. */
  function verifyCode(scope: "guest" | "host", bindId: string, phone: string, code: unknown): Reply {
    const now = clock.now();
    const key = `${scope}:${phoneKey(phone)}`;
    const rec = store.otps.get(key) ?? blankOtp();
    if (rec.lockedUntil > now) return fail("locked", rec.lockedUntil - now);
    const typed = typeof code === "string" && /^\d{6}$/.test(code) ? code : "";
    const candidate = hmacHex(kOtp, `${scope}|${bindId}|${phone}|${typed}`);
    const live = rec.codeHash !== "" && !rec.used && now < rec.expiresAt;
    // always one full comparison, whether or not a code is outstanding
    const same = constantTimeEqual(live ? rec.codeHash : "0".repeat(64), candidate);
    if (!(same && live && typed)) {
      rec.attempts += 1;
      const locked = rec.attempts >= MAX_ATTEMPTS;
      if (locked) {
        rec.lockedUntil = now + LOCK_MS;
        rec.attempts = 0;
        rec.codeHash = "";
      }
      store.otps.put(key, rec);
      logger.info("otp_rejected", { scope, locked });
      return locked ? fail("locked", LOCK_MS) : fail("invalid_code");
    }
    rec.used = true;
    rec.codeHash = "";
    rec.attempts = 0;
    store.otps.put(key, rec);
    logger.info("otp_verified", { scope });
    return { ok: true };
  }

  function openSession(kind: SessionRecord["kind"], subject: string) {
    const token = randomToken(random, 32);
    const expiresAt = clock.now() + SESSION_MS;
    store.sessions.put(hmacHex(kSession, token), { kind, subject, expiresAt });
    return { session: token, expiresIn: SESSION_MS / 1000 };
  }

  function readSession(token: unknown, kind: SessionRecord["kind"]): SessionRecord | undefined {
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{40,64}$/.test(token)) return undefined;
    const rec = store.sessions.get(hmacHex(kSession, token));
    return rec && rec.kind === kind && rec.expiresAt > clock.now() ? rec : undefined;
  }

  /** The guest's session, only valid together with the invitation it was opened for. */
  function guestSession(req: Record<string, unknown>): Invitation | Reply {
    const inv = findInvitation(req.invite);
    if (!inv) return fail("invalid_link");
    const session = readSession(req.session, "guest");
    if (!session || session.subject !== inv.id) return fail("session_expired");
    return inv;
  }

  function hostSession(req: Record<string, unknown>): Host | Reply {
    const session = readSession(req.session, "host");
    const host = session && store.hosts.entries().find(([, h]) => phoneKey(h.phone) === session.subject)?.[1];
    return host ?? fail("session_expired");
  }

  /** The answer as the guest sees it again: plain fields, sensitive ones masked. */
  function guestView(inv: Invitation, r: StoredResponse | undefined) {
    if (!r) return null;
    const masked: Record<string, string> = {};
    for (const [name, sealed] of Object.entries(r.sealed)) masked[name] = mask(openField(secrets.fieldKey, sealed, inv.id, name));
    return { attending: r.attending, fields: r.fields, masked, updatedAt: r.updatedAt };
  }

  /** Validates the form against the schema; anything unknown is dropped, anything malformed rejects the answer. */
  function cleanAnswer(raw: unknown, maxGuests: number): { attending: boolean; fields: Record<string, string>; keep: string[] } | null {
    if (!raw || typeof raw !== "object") return null;
    const a = raw as { attending?: unknown; fields?: unknown; keep?: unknown };
    if (typeof a.attending !== "boolean") return null;
    const keep = Array.isArray(a.keep) ? a.keep.filter((k): k is string => typeof k === "string") : [];
    if (!a.attending) return { attending: false, fields: {}, keep: [] };
    const input = a.fields && typeof a.fields === "object" ? (a.fields as Record<string, unknown>) : {};
    const out: Record<string, string> = {};
    for (const f of RSVP_FIELDS) {
      const v = input[f.name];
      if (typeof v !== "string" || !v.trim() || !asked(f, out)) continue;
      let s = v.trim();
      if (f.type === "count") {
        const n = Number(s);
        if (!Number.isInteger(n) || n < 1 || n > maxGuests) return null;
        s = String(n);
      } else if (f.type === "choice") {
        if (!f.options?.includes(s)) return null;
      } else if (f.type === "yesno") {
        if (s !== "Yes" && s !== "No") return null;
      } else if (f.type === "date") {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || s < DATE_RANGE.min || s > DATE_RANGE.max) return null;
      } else if (f.type === "time") {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(s)) return null;
      } else if (f.type === "people") {
        s = s
          .split("\n")
          .map((line) => line.replace(/\s+/g, " ").trim().slice(0, f.maxLength ?? 60))
          .filter(Boolean)
          .slice(0, maxGuests)
          .join("\n");
      } else {
        s = s.replace(/\s+/g, " ").slice(0, f.maxLength ?? 200);
      }
      if (s) out[f.name] = s;
    }
    if (RSVP_FIELDS.some((f) => f.required && !out[f.name])) return null;
    return { attending: true, fields: out, keep };
  }

  const actions: Record<string, (req: Record<string, unknown>) => Reply> = {
    // the landing page: is this a real invitation link? No guest data either way.
    "invite.check": (req) => (findInvitation(req.invite) ? { ok: true } : fail("invalid_link")),

    "otp.request": (req) => {
      const inv = findInvitation(req.invite);
      if (!inv) return fail("invalid_link");
      const phone = normalisePhone(req.phone);
      if (!phone) return fail("invalid_phone");
      return requestCode("guest", inv.id, phone, phone === inv.phone, `invite-day:${inv.id}:${indiaDay(clock.now())}`);
    },

    "otp.verify": (req) => {
      const inv = findInvitation(req.invite);
      if (!inv) return fail("invalid_link");
      const phone = normalisePhone(req.phone);
      if (!phone) return fail("invalid_code");
      const checked = verifyCode("guest", inv.id, phone, req.code);
      return checked.ok ? { ok: true, ...openSession("guest", inv.id) } : checked;
    },

    "rsvp.get": (req) => {
      const inv = guestSession(req);
      if ("ok" in inv) return inv;
      return {
        ok: true,
        guest: { name: inv.name, maxGuests: inv.maxGuests, room: inv.room },
        response: guestView(inv, store.responses.get(inv.id)),
      };
    },

    "rsvp.submit": (req) => {
      const inv = guestSession(req);
      if ("ok" in inv) return inv;
      const clean = cleanAnswer(req.answer, inv.maxGuests);
      if (!clean) return fail("invalid_answer");
      const existing = store.responses.get(inv.id);
      const fields: Record<string, string> = {};
      const sealed: Record<string, string> = {};
      for (const f of RSVP_FIELDS) {
        const value = clean.fields[f.name];
        if (!f.sensitive) {
          if (value) fields[f.name] = value;
        } else if (value) {
          sealed[f.name] = sealField(secrets.fieldKey, random, value, inv.id, f.name);
        } else if (clean.attending && clean.keep.includes(f.name) && existing?.sealed[f.name] && asked(f, clean.fields)) {
          // left blank on an edit: the saved value stays as it was
          sealed[f.name] = existing.sealed[f.name];
        }
      }
      const saved: StoredResponse = { invitationId: inv.id, name: inv.name, attending: clean.attending, updatedAt: clock.now(), fields, sealed, purgedAt: 0 };
      store.responses.put(inv.id, saved);
      logger.info("rsvp_saved", { invitation: inv.id, attending: clean.attending, edit: Boolean(existing) });
      let smsSent = false;
      if (settings.confirmSms) {
        try {
          sender.send(inv.phone, CONFIRM_TEXT, "confirm");
          smsSent = true;
        } catch (e) {
          logger.error("confirm_send_failed", { reason: e instanceof SmsError ? e.reason : "unknown" });
        }
      }
      return { ok: true, response: guestView(inv, saved), smsSent };
    },

    "host.otp.request": (req) => {
      const phone = normalisePhone(req.phone);
      if (!phone) return fail("invalid_phone");
      return requestCode("host", "host", phone, Boolean(store.hosts.get(phone)));
    },

    "host.otp.verify": (req) => {
      const phone = normalisePhone(req.phone);
      if (!phone) return fail("invalid_code");
      const checked = verifyCode("host", "host", phone, req.code);
      if (!checked.ok) return checked;
      const host = store.hosts.get(phone);
      // a verified code is only ever issued to a listed host, so this is the host's own number
      return host ? { ok: true, ...openSession("host", phoneKey(phone)), canViewSensitive: host.canViewSensitive } : fail("invalid_code");
    },

    "host.list": (req) => {
      const host = hostSession(req);
      if ("ok" in host) return host;
      store.audit.append({ at: clock.now(), host: host.name, action: "view_list", invitationId: "" });
      const rows = store.invitations.entries().map(([, inv]) => {
        const r = store.responses.get(inv.id);
        return {
          id: inv.id,
          name: inv.name,
          side: inv.side,
          status: r ? (r.attending ? "attending" : "declined") : "pending",
          guests: r?.attending ? Number(r.fields.guests ?? 0) : 0,
          meal: r?.attending ? (r.fields.meal ?? "") : "",
        };
      });
      const meals: Record<string, number> = {};
      for (const row of rows) if (row.meal) meals[row.meal] = (meals[row.meal] ?? 0) + row.guests;
      return {
        ok: true,
        canViewSensitive: host.canViewSensitive,
        rows,
        totals: {
          invitations: rows.length,
          attending: rows.filter((r) => r.status === "attending").length,
          declined: rows.filter((r) => r.status === "declined").length,
          pending: rows.filter((r) => r.status === "pending").length,
          guests: rows.reduce((n, r) => n + r.guests, 0),
          meals,
        },
      };
    },

    "host.details": (req) => {
      const host = hostSession(req);
      if ("ok" in host) return host;
      const inv = store.invitations.entries().find(([, i]) => i.id === req.id)?.[1];
      if (!inv) return fail("not_found");
      store.audit.append({ at: clock.now(), host: host.name, action: "view_details", invitationId: inv.id });
      const r = store.responses.get(inv.id);
      return {
        ok: true,
        name: inv.name,
        room: inv.room,
        response: r ? { attending: r.attending, fields: r.fields, sensitive: Object.keys(r.sealed), updatedAt: r.updatedAt } : null,
      };
    },

    // the one place sensitive fields leave the server in plain text: hosts with the permission, every view audited
    "host.sensitive": (req) => {
      const host = hostSession(req);
      if ("ok" in host) return host;
      if (!host.canViewSensitive) return fail("forbidden");
      const inv = store.invitations.entries().find(([, i]) => i.id === req.id)?.[1];
      if (!inv) return fail("not_found");
      store.audit.append({ at: clock.now(), host: host.name, action: "view_sensitive", invitationId: inv.id });
      const r = store.responses.get(inv.id);
      const values: Record<string, string> = {};
      for (const [name, sealed] of Object.entries(r?.sealed ?? {})) values[name] = openField(secrets.fieldKey, sealed, inv.id, name);
      return { ok: true, values };
    },
  };

  return {
    handle(req: unknown): Reply {
      if (!req || typeof req !== "object") return fail("bad_request");
      const r = req as Record<string, unknown>;
      const action = typeof r.action === "string" ? actions[r.action] : undefined;
      if (!action) return fail("bad_request");
      try {
        return action(r);
      } catch (e) {
        logger.error("unhandled", { action: String(r.action), name: e instanceof Error ? e.name : "unknown" });
        return fail("server");
      }
    },

    /**
     * The daily job: deletes sensitive fields once RETENTION_DAYS have passed since the event, and clears out
     * expired sessions, old codes and old counters.
     */
    cleanup() {
      const now = clock.now();
      let purged = 0;
      if (now >= settings.eventEnd + settings.retentionDays * DAY_MS) {
        for (const [key, r] of store.responses.entries()) {
          if (Object.keys(r.sealed).length === 0) continue;
          store.responses.put(key, { ...r, sealed: {}, purgedAt: now });
          purged++;
        }
      }
      let sessions = 0;
      for (const [key, s] of store.sessions.entries()) {
        if (s.expiresAt <= now) {
          store.sessions.delete(key);
          sessions++;
        }
      }
      for (const [key, o] of store.otps.entries()) {
        if (o.lockedUntil <= now && now - o.lastSentAt > 2 * DAY_MS) store.otps.delete(key);
      }
      const today = indiaDay(now);
      for (const [key] of store.counters.entries()) {
        const hour = /^otp-hour:(\d+)$/.exec(key);
        if ((hour && Number(hour[1]) < Math.floor(now / HOUR_MS) - 48) || (key.startsWith("invite-day:") && !key.endsWith(today))) store.counters.delete(key);
      }
      logger.info("cleanup", { purged, sessions });
      return { purged, sessions };
    },
  };
}

