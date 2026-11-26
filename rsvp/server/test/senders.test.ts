import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildAppsScript } from "../build.ts";
import { ConsoleSender } from "../src/console-sender.ts";
import { SmsError, type Http } from "../src/ports.ts";
import { CONFIRM_TEXT, Msg91Sender, otpText } from "../src/sms.ts";

const config = { authKey: "test-auth-key", senderId: "KKWEDS", otpTemplateId: "1107000000000000001", confirmTemplateId: "1107000000000000002" };

function recordingHttp(reply: { status: number; body: string } | Error) {
  const calls: { url: string; headers: Record<string, string>; body: string; timeoutMs: number }[] = [];
  const http: Http = {
    post(url, headers, body, timeoutMs) {
      calls.push({ url, headers, body, timeoutMs });
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
  return { http, calls };
}

describe("MSG91 sender", () => {
  it("posts the exact DLT text with the sender ID and template id, key in a header, nothing personal in the URL", () => {
    const { http, calls } = recordingHttp({ status: 200, body: '{"type":"success","message":"3765"}' });
    new Msg91Sender(config, http).send("9876543210", otpText("042137"), "otp");
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call.url).toBe("https://api.msg91.com/api/v2/sendsms");
    expect(call.url).not.toMatch(/\d{10}|042137/);
    expect(call.headers.authkey).toBe("test-auth-key");
    expect(call.timeoutMs).toBe(10_000);
    expect(JSON.parse(call.body)).toEqual({
      sender: "KKWEDS",
      route: "4",
      country: "91",
      DLT_TE_ID: "1107000000000000001",
      sms: [{ message: "Your RSVP verification code is 042137. Valid for 5 minutes. Do not share it with anyone.", to: ["9876543210"] }],
    });
  });

  it("uses the confirmation template for the confirmation text", () => {
    const { http, calls } = recordingHttp({ status: 200, body: '{"type":"success"}' });
    new Msg91Sender(config, http).send("9876543210", CONFIRM_TEXT, "confirm");
    expect(JSON.parse(calls[0].body).DLT_TE_ID).toBe("1107000000000000002");
  });

  it("turns provider errors and timeouts into SmsError", () => {
    const send = (reply: { status: number; body: string } | Error) => () => new Msg91Sender(config, recordingHttp(reply).http).send("9876543210", "x", "otp");
    expect(send({ status: 200, body: '{"type":"error","message":"Invalid authkey"}' })).toThrow(SmsError);
    expect(send({ status: 500, body: "Internal Server Error" })).toThrow(SmsError);
    expect(send({ status: 200, body: "not json" })).toThrow(SmsError);
    try {
      send(new Error("timeout"))();
    } catch (e) {
      expect(e).toBeInstanceOf(SmsError);
      expect((e as SmsError).reason).toBe("timeout");
    }
  });

  it("refuses to start without its settings", () => {
    const { http } = recordingHttp({ status: 200, body: "{}" });
    expect(() => new Msg91Sender({ ...config, authKey: "" }, http)).toThrow(SmsError);
    expect(() => new Msg91Sender({ ...config, senderId: "KK" }, http)).toThrow(SmsError);
    expect(() => new Msg91Sender({ ...config, otpTemplateId: "" }, http)).toThrow(SmsError);
    expect(() => new Msg91Sender({ ...config, confirmTemplateId: "" }, http).send("9876543210", CONFIRM_TEXT, "confirm")).toThrow(SmsError);
  });
});

describe("console sender", () => {
  it("prints instead of sending, in development only", () => {
    const lines: string[] = [];
    new ConsoleSender({ ENV: "development" }, (l) => lines.push(l)).send("9876543210", otpText("123456"), "otp");
    expect(lines[0]).toContain("123456");
    expect(lines[0]).toContain("not sent");
    expect(lines[0]).not.toContain("9876543210");
  });

  it("cannot be created in production, or without saying development", () => {
    expect(() => new ConsoleSender({ ENV: "production" }, () => {})).toThrow();
    expect(() => new ConsoleSender({ ENV: "development", NODE_ENV: "production" }, () => {})).toThrow();
    expect(() => new ConsoleSender({}, () => {})).toThrow();
  });

  it("is not in the production Apps Script bundle at all", async () => {
    const out = join(mkdtempSync(join(tmpdir(), "rsvp-")), "Code.js");
    await buildAppsScript(out);
    const bundle = readFileSync(out, "utf8");
    expect(bundle).toContain("api.msg91.com");
    expect(bundle).not.toMatch(/ConsoleSender|dev sms|not sent/);
    for (const fn of ["doGet", "doPost", "dailyCleanup", "createInvitationLinks"]) expect(bundle).toContain(`function ${fn}(e)`);
  });
});
