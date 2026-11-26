// Runs the real production bundle (rsvp/apps-script/Code.js as built) in a bare JavaScript context with stand-ins
// for the Apps Script services it uses: sheets, script properties, UrlFetchApp (MSG91), locks and the menu. No
// TextEncoder, crypto or structuredClone exist in that context, as in Apps Script.

import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { beforeAll, describe, expect, it } from "vitest";
import { buildAppsScript } from "../build.ts";

type Cell = string | number | boolean | Date;

class FakeSheet {
  data: Cell[][] = [];
  hidden = false;
  private width() {
    return Math.max(0, ...this.data.map((r) => r.length));
  }
  private cell(r: number, c: number) {
    while (this.data.length < r) this.data.push([]);
    const row = this.data[r - 1];
    while (row.length < c) row.push("");
    return row;
  }
  getRange(r: number, c: number, nr = 1, nc = 1) {
    const range = {
      setValues: (vals: Cell[][]) => {
        vals.forEach((row, i) => row.forEach((v, j) => (this.cell(r + i, c + j)[c + j - 1] = v)));
        return range;
      },
      setValue: (v: Cell) => range.setValues([[v]]),
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => this.data[r - 1 + i]?.[c - 1 + j] ?? "")),
      setFontWeight: () => range,
    };
    return range;
  }
  getDataRange() {
    return this.getRange(1, 1, this.data.length, this.width());
  }
  appendRow(row: Cell[]) {
    this.data.push([...row]);
  }
  getLastRow() {
    return this.data.length;
  }
  deleteRow(n: number) {
    this.data.splice(n - 1, 1);
  }
  setFrozenRows() {}
  hideSheet() {
    this.hidden = true;
  }
}

function fakeAppsScript(code: string) {
  const sheets = new Map<string, FakeSheet>();
  const props: Record<string, string> = {};
  const fetches: { url: string; options: { headers: Record<string, string>; payload: string } }[] = [];
  const logs: string[] = [];
  const alerts: string[] = [];
  let smsReply = { status: 200, body: '{"type":"success","message":"req-1"}' };

  const context: Record<string, unknown> = {
    console: { log: (s: string) => logs.push(s), error: (s: string) => logs.push(s) },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) => sheets.get(name) ?? null,
        insertSheet: (name: string) => {
          const s = new FakeSheet();
          sheets.set(name, s);
          return s;
        },
      }),
      getUi: () => ({ alert: (m: string) => alerts.push(m), createMenu: () => ({ addItem() { return this; }, addToUi() {} }) }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperties: () => ({ ...props }),
        getProperty: (k: string) => props[k] ?? null,
        setProperty: (k: string, v: string) => void (props[k] = v),
      }),
    },
    Utilities: { getUuid: () => randomUUID() },
    UrlFetchApp: {
      fetch: (url: string, options: { headers: Record<string, string>; payload: string }) => {
        fetches.push({ url, options });
        return { getResponseCode: () => smsReply.status, getContentText: () => smsReply.body };
      },
    },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: "json" }, createTextOutput: (s: string) => ({ content: s, setMimeType() { return this; } }) },
    ScriptApp: { getProjectTriggers: () => [], newTrigger: () => ({ timeBased: () => ({ everyDays: () => ({ atHour: () => ({ create() {} }) }) }) }) },
  };
  runInNewContext(code, context);
  const fn = (name: string) => context[name] as (e?: unknown) => { content: string } | undefined;
  const post = (body: Record<string, unknown>) => JSON.parse(fn("doPost")({ postData: { contents: JSON.stringify(body) } })!.content);
  const lastCode = () => {
    const sent = JSON.parse(fetches[fetches.length - 1].options.payload);
    return /code is (\d{6})/.exec(sent.sms[0].message)?.[1];
  };
  return { sheets, props, fetches, logs, alerts, run: fn, post, lastCode, failSms: (body: string) => (smsReply = { status: 200, body }) };
}

let bundle = "";
beforeAll(async () => {
  const out = join(mkdtempSync(join(tmpdir(), "rsvp-gas-")), "Code.js");
  await buildAppsScript(out);
  bundle = readFileSync(out, "utf8");
});

function preparedSheet() {
  const gas = fakeAppsScript(bundle);
  Object.assign(gas.props, {
    ENV: "production",
    SITE_URL: "https://invite.example/",
    MSG91_AUTH_KEY: "auth-key",
    MSG91_SENDER_ID: "KKWEDS",
    MSG91_OTP_TEMPLATE_ID: "1107000000000000001",
    MSG91_CONFIRM_TEMPLATE_ID: "1107000000000000002",
    EVENT_END: "2027-02-16T23:59:00+05:30",
  });
  gas.run("setUpSecrets")();
  const invitations = new FakeSheet();
  invitations.data = [
    ["Id", "Name", "Phone", "Side", "Max guests", "Room", "Link", "Token"],
    ["", "Kamla Devi", 9876543210, "Bride's side", 3, "", "", ""],
    ["", "Ramesh Kumar", "+91 91234 56780", "Groom's side", 2, "204", "", ""],
  ];
  gas.sheets.set("Invitations", invitations);
  const hosts = new FakeSheet();
  hosts.data = [
    ["Name", "Phone", "Can view sensitive"],
    ["Mahendra", 9811195171, true],
  ];
  gas.sheets.set("Hosts", hosts);
  gas.run("createInvitationLinks")();
  return { gas, invitations };
}

describe("the Apps Script bundle", () => {
  it("creates its secrets once and never replaces them", () => {
    const { gas } = preparedSheet();
    expect(gas.props.OTP_HMAC_SECRET).toMatch(/^[0-9a-f]{64}$/);
    expect(gas.props.FIELD_ENCRYPTION_KEY).toMatch(/^[0-9a-f]{64}$/);
    const before = { ...gas.props };
    gas.run("setUpSecrets")();
    expect(gas.props).toEqual(before);
  });

  it("gives each invitation an id and a 256-bit link", () => {
    const { invitations } = preparedSheet();
    const [, a, b] = invitations.data;
    expect(a[0]).toBe("INV-1");
    expect(b[0]).toBe("INV-2");
    expect(a[7]).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a[6]).toBe(`https://invite.example/#invite=${a[7]}`);
    expect(a[7]).not.toBe(b[7]);
  });

  it("runs the whole guest and host flow on the sheet, sending through MSG91", () => {
    const { gas, invitations } = preparedSheet();
    const invite = invitations.data[1][7] as string;

    expect(gas.post({ action: "otp.request", invite, phone: "98765 43210" })).toEqual({ ok: true, resendIn: 30 });
    expect(gas.fetches[0].url).toBe("https://api.msg91.com/api/v2/sendsms");
    expect(gas.fetches[0].options.headers.authkey).toBe("auth-key");
    const code = gas.lastCode();
    const signedIn = gas.post({ action: "otp.verify", invite, phone: "9876543210", code });
    expect(signedIn.ok).toBe(true);

    const answer = { attending: true, fields: { guests: "2", meal: "Jain", travelMode: "Train", ticket: "PNR4521987", people: "Ramesh (Husband)" } };
    expect(gas.post({ action: "rsvp.submit", invite, session: signedIn.session, answer })).toMatchObject({ ok: true, smsSent: true });
    expect(JSON.parse(gas.fetches[1].options.payload).DLT_TE_ID).toBe("1107000000000000002");

    const responses = gas.sheets.get("Responses")!.data;
    const header = responses[0] as string[];
    const row = responses[1];
    expect(row[header.indexOf("Name")]).toBe("Kamla Devi");
    expect(row[header.indexOf("Meal choice")]).toBe("Jain");
    expect(String(row[header.indexOf("Flight / train number or PNR (encrypted)")])).toMatch(/^v1\./);
    expect(JSON.stringify(gas.sheets.get("Responses")!.data)).not.toContain("PNR4521987");

    const back = gas.post({ action: "rsvp.get", invite, session: signedIn.session });
    expect(back.response).toMatchObject({ attending: true, fields: { meal: "Jain" }, masked: { ticket: "••••••••87" } });

    // the internal tabs are hidden and hold no code or phone number
    for (const name of ["_codes", "_sessions", "_counters"]) expect(gas.sheets.get(name)?.hidden).toBe(true);
    expect(JSON.stringify(gas.sheets.get("_codes")!.data)).not.toMatch(new RegExp(`${code}|9876543210`));

    gas.post({ action: "host.otp.request", phone: "9811195171" });
    const host = gas.post({ action: "host.otp.verify", phone: "9811195171", code: gas.lastCode() });
    expect(host).toMatchObject({ ok: true, canViewSensitive: true });
    const list = gas.post({ action: "host.list", session: host.session });
    expect(list.totals).toMatchObject({ invitations: 2, attending: 1, guests: 2, meals: { Jain: 2 } });
    expect(gas.post({ action: "host.sensitive", session: host.session, id: "INV-1" })).toEqual({ ok: true, values: { ticket: "PNR4521987" } });
    expect(gas.sheets.get("Audit log")!.data.slice(1).map((r) => r[2])).toEqual(["view_list", "view_sensitive"]);

    // logs carry no code, phone or ticket number
    const logs = gas.logs.join("\n");
    expect(logs).not.toMatch(/PNR4521987|9876543210|9811195171/);
    expect(logs).not.toMatch(new RegExp(`(?<!\\d)${code}(?!\\d)`));
  });

  it("deletes the encrypted fields in the daily clean-up once the retention period is over", () => {
    const { gas, invitations } = preparedSheet();
    const invite = invitations.data[1][7] as string;
    gas.post({ action: "otp.request", invite, phone: "9876543210" });
    const s = gas.post({ action: "otp.verify", invite, phone: "9876543210", code: gas.lastCode() });
    gas.post({ action: "rsvp.submit", invite, session: s.session, answer: { attending: true, fields: { guests: "1", meal: "Veg", travelMode: "Flight", ticket: "6E2041" } } });
    gas.props.EVENT_END = "2020-01-01T00:00:00Z";
    gas.run("dailyCleanup")();
    const responses = gas.sheets.get("Responses")!.data;
    const header = responses[0] as string[];
    expect(responses[1][header.indexOf("Flight / train number or PNR (encrypted)")]).toBe("");
    // a Date from the script's own context, so checked by its tag rather than instanceof
    expect(Object.prototype.toString.call(responses[1][header.indexOf("Sensitive deleted")])).toBe("[object Date]");
    expect(responses[1][header.indexOf("Meal choice")]).toBe("Veg");
  });

  it("reports a provider failure to the guest, and refuses to run without production settings", () => {
    const { gas, invitations } = preparedSheet();
    const invite = invitations.data[1][7] as string;
    gas.failSms('{"type":"error","message":"DLT template mismatch"}');
    expect(gas.post({ action: "otp.request", invite, phone: "9876543210" })).toEqual({ ok: false, error: "sms_failed" });
    delete gas.props.ENV;
    expect(gas.post({ action: "invite.check", invite })).toEqual({ ok: false, error: "server" });
  });
});
