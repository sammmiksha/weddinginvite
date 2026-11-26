// The RSVP server on Google Apps Script, bound to the family's Google Sheet. Built into rsvp/apps-script/Code.js by
// rsvp/server/build.ts; this bundle only ever sends real SMS through MSG91 (there is no console sender in it).
// Settings are the script's "Script properties" (Apps Script's environment variables); see SETUP.md.

import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { parseFieldKey, subKey, utf8ToBytes } from "../src/crypto.ts";
import type { Http, Logger, Random } from "../src/ports.ts";
import { SmsError } from "../src/ports.ts";
import { createRsvpService, newInvitationToken, type Reply, type RsvpService } from "../src/service.ts";
import { Msg91Sender } from "../src/sms.ts";
import { INVITATION_HEADERS, sheetStore } from "./sheet-store.ts";

const props = () => PropertiesService.getScriptProperties();

let counter = 0;
/**
 * Apps Script has no crypto.getRandomValues. Utilities.getUuid() draws from the platform's random UUIDs; each block
 * is an HMAC, keyed with the server secret, over two fresh UUIDs, the time and a counter, so the output stays
 * unpredictable to anyone without the secret even if the UUIDs were weaker than they should be.
 */
function secureRandom(key: Uint8Array): Random {
  return {
    bytes(n) {
      const out = new Uint8Array(n);
      for (let off = 0; off < n; off += 32) {
        const block = hmac(sha256, key, utf8ToBytes(`${Utilities.getUuid()}|${Utilities.getUuid()}|${Date.now()}|${counter++}`));
        out.set(block.subarray(0, Math.min(32, n - off)), off);
      }
      return out;
    },
  };
}

/** Bootstrap randomness for creating the secrets themselves: SHA-256 over many fresh UUIDs. */
function bootstrapHex(bytes: number) {
  let seed = "";
  for (let i = 0; i < 16; i++) seed += Utilities.getUuid();
  return bytesToHex(sha256(utf8ToBytes(seed))).slice(0, bytes * 2);
}

const http: Http = {
  // UrlFetchApp has no per-call timeout setting; Apps Script stops a fetch after its own limit (see SETUP.md)
  post(url, headers, body) {
    const res = UrlFetchApp.fetch(url, { method: "post", headers, payload: body, contentType: "application/json", muteHttpExceptions: true });
    return { status: res.getResponseCode(), body: res.getContentText() };
  },
};

const logger: Logger = {
  info: (event, data) => console.log(JSON.stringify({ event, ...data })),
  error: (event, data) => console.error(JSON.stringify({ event, ...data })),
};

function service(): RsvpService {
  const p = props().getProperties();
  if (p.ENV !== "production") throw new Error("Set the script property ENV to production");
  if (!p.OTP_HMAC_SECRET || p.OTP_HMAC_SECRET.length < 32) throw new Error("OTP_HMAC_SECRET is missing or shorter than 32 characters");
  const hmacSecret = utf8ToBytes(p.OTP_HMAC_SECRET);
  return createRsvpService({
    store: sheetStore(SpreadsheetApp.getActiveSpreadsheet()),
    clock: { now: () => Date.now() },
    random: secureRandom(subKey(hmacSecret, "random")),
    sender: new Msg91Sender(
      { authKey: p.MSG91_AUTH_KEY ?? "", senderId: p.MSG91_SENDER_ID ?? "", otpTemplateId: p.MSG91_OTP_TEMPLATE_ID ?? "", confirmTemplateId: p.MSG91_CONFIRM_TEMPLATE_ID ?? "" },
      http,
    ),
    logger,
    secrets: { hmacSecret, fieldKey: parseFieldKey(p.FIELD_ENCRYPTION_KEY ?? "") },
    settings: {
      eventEnd: Date.parse(p.EVENT_END ?? "2027-02-16T23:59:00+05:30"),
      retentionDays: Number(p.RETENTION_DAYS ?? 30),
      otpPerHour: Number(p.OTP_PER_HOUR ?? 200),
      otpPerInvitationPerDay: Number(p.OTP_PER_INVITATION_PER_DAY ?? 10),
      confirmSms: Boolean(p.MSG91_CONFIRM_TEMPLATE_ID),
    },
  });
}

const json = (reply: Reply) => ContentService.createTextOutput(JSON.stringify(reply)).setMimeType(ContentService.MimeType.JSON);

/** One request at a time, so limits and counters can't be raced. */
function locked<T>(run: () => T): T {
  const lock = LockService.getScriptLock();
  lock.waitLock(20_000);
  try {
    return run();
  } finally {
    lock.releaseLock();
  }
}

export function doPost(e: GoogleAppsScript.Events.DoPost) {
  let req: unknown;
  try {
    req = JSON.parse(e.postData.contents);
  } catch {
    return json({ ok: false, error: "bad_request" });
  }
  try {
    return json(locked(() => service().handle(req)));
  } catch (err) {
    logger.error("startup", { reason: err instanceof SmsError ? `sms_${err.reason}` : err instanceof Error ? err.message.slice(0, 80) : "unknown" });
    return json({ ok: false, error: "server" });
  }
}

export function doGet() {
  return json({ ok: true });
}

export function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("RSVP")
    .addItem("1. Create the secret keys", "setUpSecrets")
    .addItem("2. Create invitation links", "createInvitationLinks")
    .addItem("3. Turn on the daily clean-up", "installDailyCleanup")
    .addToUi();
}

/** Creates OTP_HMAC_SECRET and FIELD_ENCRYPTION_KEY once. It never replaces them: that would lock away saved data. */
export function setUpSecrets() {
  const p = props();
  const made: string[] = [];
  if (!p.getProperty("OTP_HMAC_SECRET")) {
    p.setProperty("OTP_HMAC_SECRET", bootstrapHex(32));
    made.push("OTP_HMAC_SECRET");
  }
  if (!p.getProperty("FIELD_ENCRYPTION_KEY")) {
    p.setProperty("FIELD_ENCRYPTION_KEY", bootstrapHex(32));
    made.push("FIELD_ENCRYPTION_KEY");
  }
  SpreadsheetApp.getUi().alert(made.length ? `Created ${made.join(" and ")}.` : "The secret keys already exist; nothing was changed.");
}

/** Gives every row on the Invitations tab without a link its own id, 256-bit token and link. */
export function createInvitationLinks() {
  const p = props().getProperties();
  if (!p.SITE_URL) throw new Error("Set the script property SITE_URL first");
  const book = SpreadsheetApp.getActiveSpreadsheet();
  sheetStore(book).invitations.entries(); // creates the tab and any missing columns
  const sheet = book.getSheetByName("Invitations")!;
  const values = sheet.getDataRange().getValues();
  const col = (h: string) => (values[0] as string[]).indexOf(h);
  const [cId, cToken, cLink, cName] = ["Id", "Token", "Link", "Name"].map(col);
  const random = secureRandom(subKey(utf8ToBytes(p.OTP_HMAC_SECRET ?? bootstrapHex(32)), "random"));
  let made = 0;
  let next = values.slice(1).reduce((n, r) => Math.max(n, Number(String(r[cId]).replace(/\D/g, "")) || 0), 0);
  for (let i = 1; i < values.length; i++) {
    if (!String(values[i][cName]).trim() || String(values[i][cToken]).trim()) continue;
    const token = newInvitationToken(random);
    if (!String(values[i][cId]).trim()) sheet.getRange(i + 1, cId + 1).setValue(`INV-${++next}`);
    sheet.getRange(i + 1, cToken + 1).setValue(token);
    sheet.getRange(i + 1, cLink + 1).setValue(`${p.SITE_URL.replace(/\/$/, "")}/#invite=${token}`);
    made++;
  }
  SpreadsheetApp.getUi().alert(`Created ${made} invitation link${made === 1 ? "" : "s"}. Columns: ${INVITATION_HEADERS.join(", ")}.`);
}

export function installDailyCleanup() {
  for (const t of ScriptApp.getProjectTriggers()) if (t.getHandlerFunction() === "dailyCleanup") ScriptApp.deleteTrigger(t);
  ScriptApp.newTrigger("dailyCleanup").timeBased().everyDays(1).atHour(3).create();
  SpreadsheetApp.getUi().alert("The daily clean-up will run every night around 3 am.");
}

export function dailyCleanup() {
  locked(() => service().cleanup());
}
