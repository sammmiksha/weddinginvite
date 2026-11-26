// The RSVP server for development: the same logic as production, over an in-memory store, with SMS printed to
// this console instead of sent. Run: npm run rsvp:dev   (then npm run dev, and open a link it prints)
// It refuses to start with ENV or NODE_ENV set to production.

import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { ConsoleSender } from "../src/console-sender.ts";
import { memoryStore } from "../src/memory-store.ts";
import { createRsvpService, newInvitationToken } from "../src/service.ts";

const env = { ...process.env, ENV: process.env.ENV ?? "development" };
const sender = new ConsoleSender(env, (line) => console.log(line)); // throws in production

const PORT = Number(process.env.RSVP_DEV_PORT ?? 8787);
const SITE = process.env.SITE_URL ?? "http://localhost:5173";
const random = { bytes: (n: number) => new Uint8Array(randomBytes(n)) };

/** Secrets come from the environment like in production; without them, fresh ones are made for this run. */
const hmacSecret = process.env.OTP_HMAC_SECRET ? new TextEncoder().encode(process.env.OTP_HMAC_SECRET) : random.bytes(32);
const fieldKey = process.env.FIELD_ENCRYPTION_KEY ? Uint8Array.from(Buffer.from(process.env.FIELD_ENCRYPTION_KEY, "hex")) : random.bytes(32);
if (!process.env.OTP_HMAC_SECRET || !process.env.FIELD_ENCRYPTION_KEY) console.log("(no OTP_HMAC_SECRET / FIELD_ENCRYPTION_KEY set: using random keys for this run)");

const store = memoryStore();
const demo = [
  { id: "INV-1", name: "Kamla Devi", phone: "9000000001", side: "Bride's side", maxGuests: 3, room: "" },
  { id: "INV-2", name: "Ramesh Kumar", phone: "9000000002", side: "Groom's side", maxGuests: 2, room: "204" },
];
console.log("\nDemo invitations (development data):");
for (const inv of demo) {
  const token = newInvitationToken(random);
  store.invitations.put(token, { ...inv, token });
  console.log(`  ${inv.name.padEnd(14)} phone ${inv.phone}  ${SITE}/#invite=${token}`);
}
store.hosts.put("9000000009", { name: "Host (all fields)", phone: "9000000009", canViewSensitive: true });
store.hosts.put("9000000008", { name: "Host (basic)", phone: "9000000008", canViewSensitive: false });
console.log(`  Host view: ${SITE}/#host   phones 9000000009 (sensitive allowed), 9000000008 (basic)\n`);

const service = createRsvpService({
  store,
  clock: { now: () => Date.now() },
  random,
  sender,
  logger: {
    info: (event, data) => console.log(`[log] ${event} ${JSON.stringify(data ?? {})}`),
    error: (event, data) => console.error(`[log:error] ${event} ${JSON.stringify(data ?? {})}`),
  },
  secrets: { hmacSecret, fieldKey },
  settings: { eventEnd: Date.parse("2027-02-16T23:59:00+05:30"), retentionDays: Number(process.env.RETENTION_DAYS ?? 30), otpPerHour: 200, otpPerInvitationPerDay: 10, confirmSms: true },
});

createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method !== "POST") {
    res.writeHead(req.method === "OPTIONS" ? 204 : 200, { "content-type": "application/json" }).end(req.method === "OPTIONS" ? "" : '{"ok":true}');
    return;
  }
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    let reply;
    try {
      reply = service.handle(JSON.parse(body));
    } catch {
      reply = { ok: false, error: "bad_request" };
    }
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(reply));
  });
}).listen(PORT, () => console.log(`RSVP dev server on http://localhost:${PORT}  (set VITE_RSVP_URL=http://localhost:${PORT} for npm run dev)`));
