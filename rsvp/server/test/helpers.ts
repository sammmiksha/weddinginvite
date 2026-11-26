import { randomBytes } from "node:crypto";
import { memoryStore } from "../src/memory-store.ts";
import { SmsError, type Host, type Invitation, type Logger, type Sender, type Settings, type SmsKind } from "../src/ports.ts";
import { createRsvpService, type Reply } from "../src/service.ts";

export const START = Date.parse("2027-01-10T04:30:00Z");
export const EVENT_END = Date.parse("2027-02-16T18:30:00Z");

export const GUEST_A: Invitation = { id: "INV-1", token: "A".repeat(10) + "tokenAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", name: "Kamla Devi", phone: "9876543210", side: "Bride's side", maxGuests: 3, room: "" };
export const GUEST_B: Invitation = { id: "INV-2", token: "B".repeat(10) + "tokenBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB", name: "Ramesh Kumar", phone: "9123456780", side: "Groom's side", maxGuests: 2, room: "204" };
export const HOST_FULL: Host = { name: "Mahendra", phone: "9811195171", canViewSensitive: true };
export const HOST_BASIC: Host = { name: "Bhawani", phone: "9999291681", canViewSensitive: false };

export interface Sent {
  to: string;
  text: string;
  kind: SmsKind;
}

/** A service over a memory store, a hand-wound clock, real randomness, and a sender and logger that record. */
export function setup(overrides: Partial<Settings> = {}) {
  let now = START;
  const sent: Sent[] = [];
  const logs: string[] = [];
  const replies: Reply[] = [];
  let failNext: SmsError["reason"] | null = null;

  const sender: Sender = {
    kind: "test",
    send(to, text, kind) {
      if (failNext) {
        const reason = failNext;
        failNext = null;
        throw new SmsError(reason);
      }
      sent.push({ to, text, kind });
    },
  };
  const logger: Logger = {
    info: (event, data) => void logs.push(JSON.stringify({ level: "info", event, data })),
    error: (event, data) => void logs.push(JSON.stringify({ level: "error", event, data })),
  };

  const store = memoryStore();
  for (const inv of [GUEST_A, GUEST_B]) store.invitations.put(inv.token, inv);
  for (const h of [HOST_FULL, HOST_BASIC]) store.hosts.put(h.phone, h);

  const service = createRsvpService({
    store,
    clock: { now: () => now },
    random: { bytes: (n) => new Uint8Array(randomBytes(n)) },
    sender,
    logger,
    secrets: { hmacSecret: new Uint8Array(randomBytes(32)), fieldKey: new Uint8Array(randomBytes(32)) },
    settings: { eventEnd: EVENT_END, retentionDays: 30, otpPerHour: 200, otpPerInvitationPerDay: 10, confirmSms: true, ...overrides },
  });

  const call = (req: Record<string, unknown>) => {
    const reply = service.handle(req);
    replies.push(reply);
    return reply as Reply & Record<string, unknown>;
  };

  /** The code in the last OTP text sent to `phone`. */
  const lastCode = (phone: string) => {
    const msg = [...sent].reverse().find((s) => s.to === phone && s.kind === "otp");
    return msg ? /code is (\d{6})\./.exec(msg.text)![1] : undefined;
  };

  /** Asks for a code on `inv` and signs in with it; returns the session. */
  const signIn = (inv: Invitation = GUEST_A) => {
    expectOk(call({ action: "otp.request", invite: inv.token, phone: inv.phone }));
    const reply = call({ action: "otp.verify", invite: inv.token, phone: inv.phone, code: lastCode(inv.phone) });
    expectOk(reply);
    return reply.session as string;
  };

  const signInHost = (host: Host = HOST_FULL) => {
    expectOk(call({ action: "host.otp.request", phone: host.phone }));
    const reply = call({ action: "host.otp.verify", phone: host.phone, code: lastCode(host.phone) });
    expectOk(reply);
    return reply.session as string;
  };

  return {
    service,
    store,
    sent,
    logs,
    replies,
    call,
    lastCode,
    signIn,
    signInHost,
    advance: (ms: number) => void (now += ms),
    failNextSms: (reason: SmsError["reason"]) => void (failNext = reason),
  };
}

export function expectOk(reply: Reply): asserts reply is { ok: true } & Record<string, unknown> {
  if (!reply.ok) throw new Error(`expected ok, got ${JSON.stringify(reply)}`);
}

export const attendingAnswer = (extra: Record<string, string> = {}) => ({
  attending: true,
  fields: { guests: "2", meal: "Jain", people: "Ramesh (Husband)", travelMode: "Train", travelFrom: "Kolkata", arrivalDate: "2027-02-13", ticket: "PNR4521987", pickup: "Yes", ...extra },
});
