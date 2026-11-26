// A guest's RSVP: kept on their phone, and saved to the family's Google Sheet through the Apps Script web app in
// rsvp/apps-script/Code.gs (its URL is VITE_RSVP_URL; see docs/RSVP-SETUP.md).

import type { Side } from "./content";

export type RsvpStatus = "attending" | "tentative" | "declined";
export type TravelMode = "flight" | "train" | "car" | "bus";

export interface Companion {
  name: string;
  relation: string;
}

export interface Travel {
  mode: TravelMode;
  from: string;
  /** yyyy-mm-dd and hh:mm, as the date and time pickers give them */
  arrivalDate: string;
  arrivalTime: string;
  /** flight or train number */
  number: string;
  departureDate: string;
  departureTime: string;
  /** null until answered; only asked for flights, trains and buses */
  pickup: boolean | null;
}

export interface GuestRsvp {
  name: string;
  phone: string;
  side: Side;
  status: RsvpStatus;
  companions: Companion[];
  travel: Travel | null;
}

/** What the guest's phone remembers: their answer, the token that lets them change it, and their room. */
export interface SavedRsvp {
  rsvp: GuestRsvp;
  token: string;
  room: string;
}

export type RsvpErrorCode = "taken" | "offline" | "notConnected" | "invalid";

export class RsvpError extends Error {
  constructor(public code: RsvpErrorCode) {
    super(code);
  }
}

const ENDPOINT: string = import.meta.env.VITE_RSVP_URL ?? "";
/** Whether this build knows where to save RSVPs. */
export const rsvpConnected = ENDPOINT !== "";

const STORE_KEY = "kk-rsvp";

export function loadSavedRsvp(): SavedRsvp | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as SavedRsvp) : null;
  } catch {
    return null;
  }
}

function remember(saved: SavedRsvp) {
  localStorage.setItem(STORE_KEY, JSON.stringify(saved));
}

/** A 10-digit Indian mobile number from whatever was typed (+91, a leading 0, spaces), or "". */
export function normalisePhone(value: string) {
  let d = value.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}

/**
 * Saves the guest's whole answer (a first RSVP or any later change) and remembers it on the phone. The body goes
 * as plain text so the browser sends it straight to Apps Script, without a CORS preflight it can't answer.
 */
export async function saveRsvp(rsvp: GuestRsvp, token: string, room: string): Promise<SavedRsvp> {
  if (!rsvpConnected) throw new RsvpError("notConnected");
  let reply: { ok: boolean; token?: string; room?: string; error?: string };
  try {
    const res = await fetch(ENDPOINT, { method: "POST", body: JSON.stringify({ rsvp, token }) });
    reply = await res.json();
  } catch {
    throw new RsvpError("offline");
  }
  if (!reply.ok) throw new RsvpError(reply.error === "taken" ? "taken" : reply.error === "invalid" ? "invalid" : "offline");
  const saved = { rsvp, token: reply.token ?? token, room: reply.room ?? room };
  remember(saved);
  return saved;
}

/** The latest room number the family has typed into the sheet; the saved copy is updated with it. */
export async function refreshRoom(saved: SavedRsvp): Promise<SavedRsvp> {
  if (!rsvpConnected) return saved;
  const url = `${ENDPOINT}?phone=${encodeURIComponent(saved.rsvp.phone)}&token=${encodeURIComponent(saved.token)}`;
  const reply: { ok: boolean; room?: string } = await fetch(url).then((r) => r.json());
  if (!reply.ok || reply.room === undefined || reply.room === saved.room) return saved;
  const next = { ...saved, room: reply.room };
  remember(next);
  return next;
}
