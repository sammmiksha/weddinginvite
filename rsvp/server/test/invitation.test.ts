import { describe, expect, it } from "vitest";
import { newInvitationToken } from "../src/service.ts";
import { RESEND_MS, SESSION_MS } from "../src/service.ts";
import { GUEST_A, GUEST_B, attendingAnswer, expectOk, setup } from "./helpers.ts";

describe("invitation links", () => {
  it("carry 256 random bits", () => {
    const random = { bytes: (n: number) => crypto.getRandomValues(new Uint8Array(n)) };
    const a = newInvitationToken(random);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newInvitationToken(random)).not.toBe(a);
  });

  it("rejects an unknown or malformed link everywhere", () => {
    const t = setup();
    for (const invite of ["", "short", "x".repeat(43), 42, undefined, "../../etc/passwd", `${GUEST_A.token}'`]) {
      expect(t.call({ action: "invite.check", invite })).toEqual({ ok: false, error: "invalid_link" });
      expect(t.call({ action: "otp.request", invite, phone: GUEST_A.phone })).toEqual({ ok: false, error: "invalid_link" });
      expect(t.call({ action: "otp.verify", invite, phone: GUEST_A.phone, code: "123456" })).toEqual({ ok: false, error: "invalid_link" });
    }
    expect(t.sent).toHaveLength(0);
    expect(t.call({ action: "invite.check", invite: GUEST_A.token })).toEqual({ ok: true });
  });

  it("rejects a tampered link", () => {
    const t = setup();
    const tampered = GUEST_A.token.slice(0, -1) + (GUEST_A.token.endsWith("A") ? "B" : "A");
    expect(t.call({ action: "invite.check", invite: tampered })).toEqual({ ok: false, error: "invalid_link" });
    expect(t.call({ action: "otp.request", invite: tampered, phone: GUEST_A.phone })).toEqual({ ok: false, error: "invalid_link" });
  });

  it("can't be reused for another guest: their number gets no code on this link", () => {
    const t = setup();
    expect(t.call({ action: "otp.request", invite: GUEST_A.token, phone: GUEST_B.phone })).toEqual({ ok: true, resendIn: 30 });
    expect(t.sent).toHaveLength(0);
  });

  it("binds a code to its link: B's code doesn't open A's invitation", () => {
    const t = setup();
    expectOk(t.call({ action: "otp.request", invite: GUEST_B.token, phone: GUEST_B.phone }));
    const code = t.lastCode(GUEST_B.phone);
    expect(t.call({ action: "otp.verify", invite: GUEST_A.token, phone: GUEST_B.phone, code })).toEqual({ ok: false, error: "invalid_code" });
  });

  it("binds a session to its invitation: A's session can't read or answer B's", () => {
    const t = setup();
    const session = t.signIn(GUEST_A);
    expectOk(t.call({ action: "rsvp.get", invite: GUEST_A.token, session }));
    expect(t.call({ action: "rsvp.get", invite: GUEST_B.token, session })).toEqual({ ok: false, error: "session_expired" });
    expect(t.call({ action: "rsvp.submit", invite: GUEST_B.token, session, answer: attendingAnswer() })).toEqual({ ok: false, error: "session_expired" });
    expect(t.store.responses.get(GUEST_B.id)).toBeUndefined();
  });

  it("rejects a tampered or guest session used as a host session", () => {
    const t = setup();
    const session = t.signIn();
    const tampered = session.slice(0, -1) + (session.endsWith("A") ? "B" : "A");
    expect(t.call({ action: "rsvp.get", invite: GUEST_A.token, session: tampered })).toEqual({ ok: false, error: "session_expired" });
    expect(t.call({ action: "host.list", session })).toEqual({ ok: false, error: "session_expired" });
  });
});

describe("sessions", () => {
  it("last 20 minutes", () => {
    const t = setup();
    const session = t.signIn();
    t.advance(SESSION_MS - 1);
    expectOk(t.call({ action: "rsvp.get", invite: GUEST_A.token, session }));
    t.advance(1);
    expect(t.call({ action: "rsvp.get", invite: GUEST_A.token, session })).toEqual({ ok: false, error: "session_expired" });
    expect(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: { attending: false } })).toEqual({ ok: false, error: "session_expired" });
  });

  it("an edit needs the same link and a fresh code; the old code doesn't come back", () => {
    const t = setup();
    const first = t.signIn();
    const oldCode = t.lastCode(GUEST_A.phone);
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session: first, answer: attendingAnswer() }));
    t.advance(SESSION_MS + RESEND_MS);

    expect(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session: first, answer: { attending: false } })).toEqual({ ok: false, error: "session_expired" });
    expect(t.call({ action: "otp.verify", invite: GUEST_A.token, phone: GUEST_A.phone, code: oldCode })).toEqual({ ok: false, error: "invalid_code" });

    const second = t.signIn();
    const got = t.call({ action: "rsvp.get", invite: GUEST_A.token, session: second });
    expectOk(got);
    expect(got.response).toMatchObject({ attending: true, fields: { meal: "Jain" }, masked: { ticket: "••••••••87" } });

    // change the meal, leave the ticket number as saved
    const edit = attendingAnswer({ meal: "Veg", ticket: "" });
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session: second, answer: { ...edit, keep: ["ticket"] } }));
    const again = t.call({ action: "rsvp.get", invite: GUEST_A.token, session: second });
    expect(again.response).toMatchObject({ fields: { meal: "Veg" }, masked: { ticket: "••••••••87" } });
  });
});
