import { describe, expect, it } from "vitest";
import { constantTimeEqual, otpCode } from "../src/crypto.ts";
import { CODES_PER_DAY, LOCK_MS, OTP_TTL_MS, RESEND_MS } from "../src/service.ts";
import { GUEST_A, GUEST_B, expectOk, setup } from "./helpers.ts";

const request = (t: ReturnType<typeof setup>, phone = GUEST_A.phone, invite = GUEST_A.token) => t.call({ action: "otp.request", invite, phone });
const verify = (t: ReturnType<typeof setup>, code: string | undefined, phone = GUEST_A.phone, invite = GUEST_A.token) =>
  t.call({ action: "otp.verify", invite, phone, code });

describe("OTP codes", () => {
  it("are six digits, zero-padded, from the secure source", () => {
    const zeros = { bytes: (n: number) => new Uint8Array(n) };
    expect(otpCode(zeros)).toBe("000000");
    // 4294000000 and above is thrown away, so a draw of all-0xff is rejected and the next draw is used
    let first = true;
    const skewed = { bytes: (n: number) => (first ? ((first = false), new Uint8Array(n).fill(255)) : Uint8Array.of(0, 0, 0, 42)) };
    expect(otpCode(skewed)).toBe("000042");
  });

  it("compares in constant time and only equal strings match", () => {
    expect(constantTimeEqual("abc123", "abc123")).toBe(true);
    expect(constantTimeEqual("abc123", "abc124")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });

  it("signs in with the right code, which is sent in the exact DLT template text", () => {
    const t = setup();
    expect(request(t)).toEqual({ ok: true, resendIn: 30 });
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0].text).toMatch(/^Your RSVP verification code is \d{6}\. Valid for 5 minutes\. Do not share it with anyone\.$/);
    const reply = verify(t, t.lastCode(GUEST_A.phone));
    expectOk(reply);
    expect(reply.session).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(reply.expiresIn).toBe(20 * 60);
  });

  it("rejects a wrong code, and the right one still works afterwards", () => {
    const t = setup();
    request(t);
    const code = t.lastCode(GUEST_A.phone)!;
    const wrong = code === "123456" ? "654321" : "123456";
    expect(verify(t, wrong)).toEqual({ ok: false, error: "invalid_code" });
    expect(verify(t, "abc")).toEqual({ ok: false, error: "invalid_code" });
    expectOk(verify(t, code));
  });

  it("rejects an expired code", () => {
    const t = setup();
    request(t);
    t.advance(OTP_TTL_MS + 1);
    expect(verify(t, t.lastCode(GUEST_A.phone))).toEqual({ ok: false, error: "invalid_code" });
  });

  it("accepts each code once", () => {
    const t = setup();
    request(t);
    const code = t.lastCode(GUEST_A.phone);
    expectOk(verify(t, code));
    expect(verify(t, code)).toEqual({ ok: false, error: "invalid_code" });
  });

  it("replaces the previous code when a new one is sent", () => {
    const t = setup();
    request(t);
    const first = t.lastCode(GUEST_A.phone);
    t.advance(RESEND_MS);
    expectOk(request(t));
    const second = t.lastCode(GUEST_A.phone);
    if (first !== second) expect(verify(t, first)).toEqual({ ok: false, error: "invalid_code" });
    expectOk(verify(t, second));
  });

  it("locks the number for 15 minutes after five wrong attempts", () => {
    const t = setup();
    request(t);
    const code = t.lastCode(GUEST_A.phone)!;
    const wrong = code === "000000" ? "111111" : "000000";
    for (let i = 0; i < 4; i++) expect(verify(t, wrong)).toEqual({ ok: false, error: "invalid_code" });
    expect(verify(t, wrong)).toEqual({ ok: false, error: "locked", retryAfter: 900 });
    // locked: even the right code and a new request are refused
    expect(verify(t, code)).toMatchObject({ ok: false, error: "locked" });
    expect(request(t)).toMatchObject({ ok: false, error: "locked" });
    t.advance(LOCK_MS);
    expectOk(request(t));
    expectOk(verify(t, t.lastCode(GUEST_A.phone)));
  });

  it("waits 30 seconds between codes and allows five a day", () => {
    const t = setup();
    expectOk(request(t));
    expect(request(t)).toEqual({ ok: false, error: "too_soon", retryAfter: 30 });
    t.advance(RESEND_MS - 1000);
    expect(request(t)).toEqual({ ok: false, error: "too_soon", retryAfter: 1 });
    t.advance(1000);
    expectOk(request(t));
    for (let i = 2; i < CODES_PER_DAY; i++) {
      t.advance(RESEND_MS);
      expectOk(request(t));
    }
    t.advance(RESEND_MS);
    expect(request(t)).toEqual({ ok: false, error: "daily_limit" });
    expect(t.sent).toHaveLength(CODES_PER_DAY);
    t.advance(24 * 3_600_000);
    expectOk(request(t));
  });

  it("caps codes per invitation per day, across every number tried on it", () => {
    const t = setup({ otpPerInvitationPerDay: 3 });
    for (const phone of ["9000000001", "9000000002", "9000000003"]) expectOk(request(t, phone));
    expect(request(t, "9000000004")).toEqual({ ok: false, error: "daily_limit" });
  });

  it("caps texts per hour across all numbers (Apps Script's stand-in for a per-IP limit)", () => {
    const t = setup({ otpPerHour: 1 });
    expectOk(request(t));
    expect(request(t, GUEST_B.phone, GUEST_B.token)).toEqual({ ok: false, error: "busy" });
    t.advance(3_600_000);
    expectOk(request(t, GUEST_B.phone, GUEST_B.token));
  });

  it("gives a number that isn't on the invitation the same answer, and sends it nothing", () => {
    const t = setup();
    const outsider = "9000000001";
    const listed = request(t);
    const unlisted = request(t, outsider);
    expect(unlisted).toEqual(listed);
    expect(t.sent.map((s) => s.to)).toEqual([GUEST_A.phone]);
    // and the same limits apply, so the limits don't tell either
    expect(request(t, outsider)).toEqual(request(t));
    for (const code of ["000000", "123456", t.lastCode(GUEST_A.phone)]) expect(verify(t, code, outsider)).toEqual({ ok: false, error: "invalid_code" });
  });

  it("explains a failed or timed-out text clearly", () => {
    const t = setup();
    t.failNextSms("timeout");
    expect(request(t)).toEqual({ ok: false, error: "sms_failed" });
    t.advance(RESEND_MS);
    t.failNextSms("provider");
    expect(request(t)).toEqual({ ok: false, error: "sms_failed" });
  });

  it("stores only an HMAC of the code", () => {
    const t = setup();
    request(t);
    const code = t.lastCode(GUEST_A.phone)!;
    const stored = JSON.stringify(t.store.otps.entries());
    expect(stored).not.toContain(code);
    expect(stored).not.toContain(GUEST_A.phone);
    expect(t.store.otps.entries()[0][1].codeHash).toMatch(/^[0-9a-f]{64}$/);
  });
});
