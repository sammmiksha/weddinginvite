// Talks to the RSVP server (rsvp/server: Google Apps Script in production, `npm run rsvp:dev` locally). Its URL is
// VITE_RSVP_URL. Requests are plain-text POSTs so the browser sends them to Apps Script without a CORS preflight.

export type ApiError =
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
  | "server"
  | "offline";

export type ApiReply<T> = ({ ok: true } & T) | { ok: false; error: ApiError; retryAfter?: number };

const ENDPOINT: string = import.meta.env.VITE_RSVP_URL ?? "";
/** Whether this build knows where the RSVP server is. */
export const rsvpConnected = ENDPOINT !== "";

export async function api<T = object>(action: string, payload: Record<string, unknown> = {}): Promise<ApiReply<T>> {
  try {
    const res = await fetch(ENDPOINT, { method: "POST", body: JSON.stringify({ action, ...payload }) });
    return (await res.json()) as ApiReply<T>;
  } catch {
    return { ok: false, error: "offline" };
  }
}

/** The invitation link's secret, from `#invite=…` (the part after # never reaches any server's logs). */
export function inviteFromUrl() {
  return /(?:^#|&)invite=([A-Za-z0-9_-]{22,64})/.exec(window.location.hash)?.[1] ?? "";
}

export const isHostUrl = () => window.location.hash === "#host";

export interface GuestInfo {
  name: string;
  maxGuests: number;
  room: string;
}

export interface SavedAnswer {
  attending: boolean;
  fields: Record<string, string>;
  /** sensitive answers, masked by the server */
  masked: Record<string, string>;
  updatedAt: number;
}
