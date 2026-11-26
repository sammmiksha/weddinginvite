import { describe, expect, it } from "vitest";
import { CONFIRM_TEXT } from "../src/sms.ts";
import { EVENT_END, GUEST_A, GUEST_B, HOST_BASIC, HOST_FULL, attendingAnswer, expectOk, setup } from "./helpers.ts";

const DAY = 86_400_000;

describe("the guest's answer", () => {
  it("asks attending first: a no saves nothing else", () => {
    const t = setup();
    const session = t.signIn();
    const reply = t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: { attending: false, fields: { meal: "Veg", ticket: "X1" } } });
    expectOk(reply);
    expect(t.store.responses.get(GUEST_A.id)).toMatchObject({ attending: false, fields: {}, sealed: {} });
  });

  it("checks the form against the schema", () => {
    const t = setup();
    const session = t.signIn();
    const submit = (answer: unknown) => t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer });
    expect(submit(attendingAnswer({ guests: "4" }))).toEqual({ ok: false, error: "invalid_answer" }); // over the household's 3
    expect(submit(attendingAnswer({ meal: "Pizza" }))).toEqual({ ok: false, error: "invalid_answer" });
    expect(submit(attendingAnswer({ arrivalDate: "2026-01-01" }))).toEqual({ ok: false, error: "invalid_answer" });
    expect(submit({ attending: true, fields: { guests: "1" } })).toEqual({ ok: false, error: "invalid_answer" }); // meal is required
    expect(submit({ attending: "yes" })).toEqual({ ok: false, error: "invalid_answer" });
    expectOk(submit(attendingAnswer({ shoeSize: "9" })));
    expect(t.store.responses.get(GUEST_A.id)!.fields).not.toHaveProperty("shoeSize");
  });

  it("only keeps the ticket number when travelling by flight or train", () => {
    const t = setup();
    const session = t.signIn();
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer({ travelMode: "Car" }) }));
    expect(t.store.responses.get(GUEST_A.id)!.sealed).toEqual({});
  });

  it("encrypts sensitive fields, bound to their guest and field", () => {
    const t = setup();
    const session = t.signIn();
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer() }));
    const stored = t.store.responses.get(GUEST_A.id)!;
    expect(stored.sealed.ticket).toMatch(/^v1\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
    expect(JSON.stringify(stored)).not.toContain("PNR4521987");
    // the same ciphertext moved to another guest's row won't open there
    t.store.responses.put(GUEST_B.id, { ...stored, invitationId: GUEST_B.id });
    const host = t.signInHost();
    expect(t.call({ action: "host.sensitive", session: host, id: GUEST_B.id })).toEqual({ ok: false, error: "server" });
  });

  it("sends a confirmation text with nothing personal in it", () => {
    const t = setup();
    const session = t.signIn();
    const reply = t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer() });
    expect(reply).toMatchObject({ ok: true, smsSent: true });
    const confirm = t.sent.find((s) => s.kind === "confirm")!;
    expect(confirm.text).toBe(CONFIRM_TEXT);
    expect(confirm.text).not.toMatch(/Kamla|PNR|Jain|\d/);
  });

  it("still saves the answer when the confirmation text fails", () => {
    const t = setup();
    const session = t.signIn();
    t.failNextSms("provider");
    expect(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer() })).toMatchObject({ ok: true, smsSent: false });
    expect(t.store.responses.get(GUEST_A.id)?.attending).toBe(true);
  });
});

describe("the host view", () => {
  it("signs in only listed hosts, with the same answer for anyone else", () => {
    const t = setup();
    const listed = t.call({ action: "host.otp.request", phone: HOST_FULL.phone });
    const other = t.call({ action: "host.otp.request", phone: GUEST_A.phone });
    expect(other).toEqual(listed);
    expect(t.sent.map((s) => s.to)).toEqual([HOST_FULL.phone]);
    expect(t.call({ action: "host.otp.verify", phone: GUEST_A.phone, code: t.lastCode(HOST_FULL.phone) })).toEqual({ ok: false, error: "invalid_code" });
  });

  it("shows names, attendance and counts, and audits the view", () => {
    const t = setup();
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session: t.signIn(), answer: attendingAnswer() }));
    const session = t.signInHost(HOST_BASIC);
    const list = t.call({ action: "host.list", session });
    expectOk(list);
    expect(list.rows).toEqual([
      { id: GUEST_A.id, name: GUEST_A.name, side: GUEST_A.side, status: "attending", guests: 2, meal: "Jain" },
      { id: GUEST_B.id, name: GUEST_B.name, side: GUEST_B.side, status: "pending", guests: 0, meal: "" },
    ]);
    expect(list.totals).toEqual({ invitations: 2, attending: 1, declined: 0, pending: 1, guests: 2, meals: { Jain: 2 } });
    expect(t.store.audit.all()).toEqual([{ at: expect.any(Number), host: HOST_BASIC.name, action: "view_list", invitationId: "" }]);
  });

  it("keeps sensitive fields behind the separate permission, auditing every view", () => {
    const t = setup();
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session: t.signIn(), answer: attendingAnswer() }));
    const basic = t.signInHost(HOST_BASIC);
    const details = t.call({ action: "host.details", session: basic, id: GUEST_A.id });
    expect(details).toMatchObject({ ok: true, response: { sensitive: ["ticket"] } });
    expect(JSON.stringify(details)).not.toContain("PNR4521987");
    expect(t.call({ action: "host.sensitive", session: basic, id: GUEST_A.id })).toEqual({ ok: false, error: "forbidden" });

    const full = t.signInHost(HOST_FULL);
    expect(t.call({ action: "host.sensitive", session: full, id: GUEST_A.id })).toEqual({ ok: true, values: { ticket: "PNR4521987" } });
    expect(t.store.audit.all().map((e) => [e.host, e.action, e.invitationId])).toEqual([
      [HOST_BASIC.name, "view_details", GUEST_A.id],
      [HOST_FULL.name, "view_sensitive", GUEST_A.id],
    ]);
  });
});

describe("retention", () => {
  it("deletes sensitive fields 30 days after the event, and nothing before", () => {
    const t = setup();
    const session = t.signIn();
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer() }));
    t.advance(EVENT_END + 29 * DAY - Date.parse("2027-01-10T04:30:00Z"));
    expect(t.service.cleanup().purged).toBe(0);
    expect(t.store.responses.get(GUEST_A.id)!.sealed).toHaveProperty("ticket");
    t.advance(DAY);
    expect(t.service.cleanup().purged).toBe(1);
    const r = t.store.responses.get(GUEST_A.id)!;
    expect(r.sealed).toEqual({});
    expect(r.purgedAt).toBeGreaterThan(0);
    expect(r.fields.meal).toBe("Jain");
  });

  it("follows the configured number of days", () => {
    const t = setup({ retentionDays: 7 });
    expectOk(t.call({ action: "rsvp.submit", invite: GUEST_A.token, session: t.signIn(), answer: attendingAnswer() }));
    t.advance(EVENT_END + 7 * DAY - Date.parse("2027-01-10T04:30:00Z"));
    expect(t.service.cleanup().purged).toBe(1);
  });

  it("clears expired sessions", () => {
    const t = setup();
    t.signIn();
    t.advance(21 * 60_000);
    expect(t.service.cleanup().sessions).toBe(1);
    expect(t.store.sessions.entries()).toHaveLength(0);
  });
});

describe("nothing secret leaks", () => {
  it("no OTP, phone or sensitive value appears in any log or API reply", () => {
    const t = setup();
    const secrets = ["PNR4521987", "TRAIN99887766"];
    // a full guest journey, mistakes included, an edit, and every host view without the sensitive one
    t.call({ action: "otp.request", invite: GUEST_A.token, phone: "9000000001" });
    t.call({ action: "otp.verify", invite: GUEST_A.token, phone: "9000000001", code: "123456" });
    const session = t.signIn();
    t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer({ guests: "9" }) });
    t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer() });
    t.call({ action: "rsvp.get", invite: GUEST_A.token, session });
    t.call({ action: "rsvp.submit", invite: GUEST_A.token, session, answer: attendingAnswer({ ticket: secrets[1] }) });
    t.failNextSms("timeout");
    t.advance(31_000);
    t.call({ action: "otp.request", invite: GUEST_A.token, phone: GUEST_A.phone });
    t.call({ action: "otp.request", invite: GUEST_B.token, phone: GUEST_B.phone });
    t.call({ action: "otp.verify", invite: GUEST_B.token, phone: GUEST_B.phone, code: "000000" });
    const host = t.signInHost(HOST_BASIC);
    t.call({ action: "host.list", session: host });
    t.call({ action: "host.details", session: host, id: GUEST_A.id });
    t.call({ action: "host.sensitive", session: host, id: GUEST_A.id });
    t.call({ action: "nonsense" });
    t.service.cleanup();

    const codes = t.sent.filter((s) => s.kind === "otp").map((s) => /code is (\d{6})/.exec(s.text)![1]);
    expect(codes.length).toBeGreaterThan(2);
    const logs = t.logs.join("\n");
    const replies = JSON.stringify(t.replies);
    for (const text of [logs, replies]) {
      // a code on its own, not as six digits inside a longer number such as a timestamp
      for (const code of codes) expect(text).not.toMatch(new RegExp(`(?<!\\d)${code}(?!\\d)`));
      for (const secret of secrets) expect(text).not.toContain(secret);
    }
    // phone numbers stay out of the logs too
    for (const phone of [GUEST_A.phone, GUEST_B.phone, HOST_BASIC.phone, "9000000001"]) expect(logs).not.toContain(phone);
    expect(t.logs.length).toBeGreaterThan(5);
  });
});
