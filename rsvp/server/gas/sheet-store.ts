// The store on Google Sheets: one tab per table, columns found by their header names (so the family can reorder or
// add columns). Tabs the family never needs (codes, sessions, counters) are created hidden.

import { RSVP_FIELDS } from "../../../src/rsvp-schema.ts";
import type { AuditEntry, Host, Invitation, OtpRecord, SessionRecord, Store, StoredResponse, Table } from "../src/ports.ts";

type Cell = string | number | boolean | Date;
type Rec = Record<string, Cell>;

interface Mapping<T> {
  name: string;
  headers: string[];
  hidden?: boolean;
  keyOf(rec: Rec): string;
  read(rec: Rec): T | undefined;
  write(key: string, value: T): Rec;
}

const str = (v: Cell | undefined) => (v === undefined || v === null ? "" : v instanceof Date ? String(v.getTime()) : String(v));
const num = (v: Cell | undefined) => (v instanceof Date ? v.getTime() : Number(v) || 0);
const yes = (v: Cell | undefined) => v === true || /^(true|yes|y|1)$/i.test(str(v).trim());
const digits = (v: Cell | undefined) => {
  const d = str(v).replace(/\D/g, "");
  return d.length > 10 ? d.slice(-10) : d;
};
/** A typed value that would start a formula is stored as text. */
const safe = (v: Cell) => (typeof v === "string" && /^[=+\-@]/.test(v) ? `'${v}` : v);

class SheetTable<T> implements Table<T> {
  private rows: { key: string; value: T; line: number; rec: Rec }[] | null = null;
  private columns: string[] = [];

  constructor(
    private book: GoogleAppsScript.Spreadsheet.Spreadsheet,
    private m: Mapping<T>,
  ) {}

  private sheet() {
    let s = this.book.getSheetByName(this.m.name);
    if (!s) {
      s = this.book.insertSheet(this.m.name);
      s.getRange(1, 1, 1, this.m.headers.length).setValues([this.m.headers]).setFontWeight("bold");
      s.setFrozenRows(1);
      if (this.m.hidden) s.hideSheet();
    }
    return s;
  }

  private load() {
    if (this.rows) return this.rows;
    const s = this.sheet();
    const values = s.getDataRange().getValues() as Cell[][];
    this.columns = (values[0] ?? []).map((h) => str(h).trim());
    const missing = this.m.headers.filter((h) => !this.columns.includes(h));
    if (missing.length) {
      s.getRange(1, this.columns.length + 1, 1, missing.length).setValues([missing]).setFontWeight("bold");
      this.columns.push(...missing);
    }
    this.rows = [];
    for (let i = 1; i < values.length; i++) {
      const rec: Rec = {};
      this.columns.forEach((h, c) => (rec[h] = values[i][c] ?? ""));
      const value = this.m.read(rec);
      if (value !== undefined) this.rows.push({ key: this.m.keyOf(rec), value, line: i + 1, rec });
    }
    return this.rows;
  }

  get(key: string) {
    return this.load().find((r) => r.key === key)?.value;
  }

  put(key: string, value: T) {
    const rows = this.load();
    const s = this.sheet();
    const hit = rows.find((r) => r.key === key);
    const rec = { ...(hit?.rec ?? {}), ...this.m.write(key, value) };
    const line = this.columns.map((h) => safe(rec[h] ?? ""));
    if (hit) {
      s.getRange(hit.line, 1, 1, line.length).setValues([line]);
      Object.assign(hit, { value, rec });
    } else {
      s.appendRow(line);
      rows.push({ key, value, line: s.getLastRow(), rec });
    }
  }

  delete(key: string) {
    const hit = this.load().find((r) => r.key === key);
    if (!hit) return;
    this.sheet().deleteRow(hit.line);
    this.rows = null; // lines below have moved up
  }

  entries() {
    return this.load().map((r) => [r.key, r.value] as [string, T]);
  }
}

export const INVITATION_HEADERS = ["Id", "Name", "Phone", "Side", "Max guests", "Room", "Link", "Token"];

export function sheetStore(book: GoogleAppsScript.Spreadsheet.Spreadsheet): Store {
  const invitations = new SheetTable<Invitation>(book, {
    name: "Invitations",
    headers: INVITATION_HEADERS,
    keyOf: (r) => str(r.Token).trim(),
    read: (r) =>
      str(r.Token).trim() && str(r.Id).trim()
        ? { id: str(r.Id).trim(), token: str(r.Token).trim(), name: str(r.Name).trim(), phone: digits(r.Phone), side: str(r.Side), maxGuests: Math.max(1, num(r["Max guests"]) || 1), room: str(r.Room) }
        : undefined,
    write: (_k, v) => ({ Id: v.id, Name: v.name, Phone: v.phone, Side: v.side, "Max guests": v.maxGuests, Room: v.room, Token: v.token }),
  });

  const fieldHeaders = RSVP_FIELDS.map((f) => (f.sensitive ? `${f.label} (encrypted)` : f.label));
  const responses = new SheetTable<StoredResponse>(book, {
    name: "Responses",
    headers: ["Id", "Name", "Updated", "Attending", ...fieldHeaders, "Sensitive deleted"],
    keyOf: (r) => str(r.Id).trim(),
    read: (r) => {
      if (!str(r.Id).trim()) return undefined;
      const fields: Record<string, string> = {};
      const sealed: Record<string, string> = {};
      RSVP_FIELDS.forEach((f, i) => {
        const v = str(r[fieldHeaders[i]]).replace(/^'/, "");
        if (v) (f.sensitive ? sealed : fields)[f.name] = v;
      });
      return { invitationId: str(r.Id).trim(), name: str(r.Name), attending: str(r.Attending) === "Yes", updatedAt: num(r.Updated), fields, sealed, purgedAt: num(r["Sensitive deleted"]) };
    },
    write: (_k, v) => {
      const rec: Rec = { Id: v.invitationId, Name: v.name, Updated: new Date(v.updatedAt), Attending: v.attending ? "Yes" : "No", "Sensitive deleted": v.purgedAt ? new Date(v.purgedAt) : "" };
      RSVP_FIELDS.forEach((f, i) => (rec[fieldHeaders[i]] = (f.sensitive ? v.sealed : v.fields)[f.name] ?? ""));
      return rec;
    },
  });

  const otps = new SheetTable<OtpRecord>(book, {
    name: "_codes",
    hidden: true,
    headers: ["Key", "Code hash", "Expires", "Used", "Attempts", "Locked until", "Last sent", "Day", "Day count"],
    keyOf: (r) => str(r.Key),
    read: (r) =>
      str(r.Key)
        ? { codeHash: str(r["Code hash"]), expiresAt: num(r.Expires), used: yes(r.Used), attempts: num(r.Attempts), lockedUntil: num(r["Locked until"]), lastSentAt: num(r["Last sent"]), day: str(r.Day), dayCount: num(r["Day count"]) }
        : undefined,
    write: (k, v) => ({ Key: k, "Code hash": v.codeHash, Expires: v.expiresAt, Used: v.used, Attempts: v.attempts, "Locked until": v.lockedUntil, "Last sent": v.lastSentAt, Day: v.day, "Day count": v.dayCount }),
  });

  const sessions = new SheetTable<SessionRecord>(book, {
    name: "_sessions",
    hidden: true,
    headers: ["Key", "Kind", "Subject", "Expires"],
    keyOf: (r) => str(r.Key),
    read: (r) => (str(r.Key) ? { kind: str(r.Kind) === "host" ? "host" : "guest", subject: str(r.Subject), expiresAt: num(r.Expires) } : undefined),
    write: (k, v) => ({ Key: k, Kind: v.kind, Subject: v.subject, Expires: v.expiresAt }),
  });

  const hosts = new SheetTable<Host>(book, {
    name: "Hosts",
    headers: ["Name", "Phone", "Can view sensitive"],
    keyOf: (r) => digits(r.Phone),
    read: (r) => (digits(r.Phone).length === 10 ? { name: str(r.Name).trim(), phone: digits(r.Phone), canViewSensitive: yes(r["Can view sensitive"]) } : undefined),
    write: (_k, v) => ({ Name: v.name, Phone: v.phone, "Can view sensitive": v.canViewSensitive }),
  });

  const counters = new SheetTable<number>(book, {
    name: "_counters",
    hidden: true,
    headers: ["Key", "Value"],
    keyOf: (r) => str(r.Key),
    read: (r) => (str(r.Key) ? num(r.Value) : undefined),
    write: (k, v) => ({ Key: k, Value: v }),
  });

  const auditSheet = () => {
    let s = book.getSheetByName("Audit log");
    if (!s) {
      s = book.insertSheet("Audit log");
      s.getRange(1, 1, 1, 4).setValues([["Time", "Host", "Action", "Invitation"]]).setFontWeight("bold");
      s.setFrozenRows(1);
    }
    return s;
  };

  return {
    invitations,
    responses,
    otps,
    sessions,
    hosts,
    counters,
    audit: {
      append: (e: AuditEntry) => void auditSheet().appendRow([new Date(e.at), e.host, e.action, e.invitationId]),
      all: () =>
        (auditSheet().getDataRange().getValues() as Cell[][])
          .slice(1)
          .map((r) => ({ at: num(r[0]), host: str(r[1]), action: str(r[2]) as AuditEntry["action"], invitationId: str(r[3]) })),
    },
  };
}
