// What the RSVP core needs from the platform it runs on (Google Apps Script in production, Node for development
// and tests). Everything is synchronous: Apps Script's doPost must return its answer synchronously.

export interface Clock {
  /** milliseconds since the epoch */
  now(): number;
}

/** A cryptographically secure source of random bytes. */
export interface Random {
  bytes(n: number): Uint8Array;
}

/** Event logging. Only non-personal values may be passed: ids, counts, outcomes; never phones, codes or fields. */
export interface Logger {
  info(event: string, data?: Record<string, string | number | boolean>): void;
  error(event: string, data?: Record<string, string | number | boolean>): void;
}

export type SmsKind = "otp" | "confirm";

export class SmsError extends Error {
  reason: "timeout" | "provider" | "config";
  constructor(reason: "timeout" | "provider" | "config") {
    super(`sms ${reason}`);
    this.reason = reason;
    this.name = "SmsError";
  }
}

/** Sends one SMS; throws SmsError when it could not be handed to the provider. */
export interface Sender {
  readonly kind: "console" | "msg91" | "test";
  send(to: string, text: string, kind: SmsKind): void;
}

/** One HTTP POST, for the real SMS sender. */
export interface Http {
  post(url: string, headers: Record<string, string>, body: string, timeoutMs: number): { status: number; body: string };
}

export interface Invitation {
  /** stable id the family's sheet uses for this household */
  id: string;
  /** the secret in the invitation link (base64url, 256 bits) */
  token: string;
  name: string;
  /** 10-digit Indian mobile number */
  phone: string;
  side: string;
  maxGuests: number;
  room: string;
}

export interface StoredResponse {
  invitationId: string;
  name: string;
  attending: boolean;
  updatedAt: number;
  /** non-sensitive answers */
  fields: Record<string, string>;
  /** sensitive answers, each encrypted (see crypto.ts sealField) */
  sealed: Record<string, string>;
  /** when the sensitive answers were deleted after the event, or 0 */
  purgedAt: number;
}

export interface OtpRecord {
  /** HMAC of scope, invitation, phone and code; "" when no code is outstanding */
  codeHash: string;
  expiresAt: number;
  used: boolean;
  /** wrong attempts since the last success or lock */
  attempts: number;
  lockedUntil: number;
  lastSentAt: number;
  /** India date (yyyy-mm-dd) the daily count belongs to */
  day: string;
  dayCount: number;
}

export interface SessionRecord {
  kind: "guest" | "host";
  /** invitation id for a guest, host phone key for a host */
  subject: string;
  expiresAt: number;
}

export interface Host {
  name: string;
  phone: string;
  canViewSensitive: boolean;
}

export interface AuditEntry {
  at: number;
  host: string;
  action: "view_list" | "view_details" | "view_sensitive";
  invitationId: string;
}

export interface Table<T> {
  get(key: string): T | undefined;
  put(key: string, row: T): void;
  delete(key: string): void;
  entries(): [string, T][];
}

export interface Store {
  /** keyed by invitation token */
  invitations: Table<Invitation>;
  /** keyed by invitation id */
  responses: Table<StoredResponse>;
  /** keyed by scope and phone key */
  otps: Table<OtpRecord>;
  /** keyed by session token hash */
  sessions: Table<SessionRecord>;
  /** keyed by phone */
  hosts: Table<Host>;
  counters: Table<number>;
  audit: { append(entry: AuditEntry): void; all(): AuditEntry[] };
}

export interface Settings {
  /** end of the last function (ms); sensitive fields are deleted retentionDays after it */
  eventEnd: number;
  retentionDays: number;
  /** OTP texts sent per hour across all numbers (Apps Script cannot see a caller's IP; see SETUP.md) */
  otpPerHour: number;
  /** OTP texts per invitation per day, across all numbers tried on it */
  otpPerInvitationPerDay: number;
  /** whether a confirmation SMS template is registered */
  confirmSms: boolean;
}

export interface Secrets {
  /** server secret for every HMAC (OTP_HMAC_SECRET) */
  hmacSecret: Uint8Array;
  /** 32-byte AES-256-GCM key for sensitive fields (FIELD_ENCRYPTION_KEY) */
  fieldKey: Uint8Array;
}
