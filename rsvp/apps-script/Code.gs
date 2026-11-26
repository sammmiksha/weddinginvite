/**
 * Koshal & Krishna — guest RSVPs, saved to this Google Sheet.
 *
 * Deployed as a web app (see docs/RSVP-SETUP.md). The invitation sends each guest's answer here; one row per
 * guest, found by their mobile number. The family reads the sheet, and types a room number into the "Room"
 * column whenever one is assigned — the guest sees it on their RSVP page the next time they open it.
 *
 *   POST  {"rsvp": {...}, "token": "..."}    save or update a guest's RSVP; returns {ok, token, room}
 *   GET   ?phone=9876543210&token=...         a guest's room number; returns {ok, room}
 *
 * The token is handed to the guest's phone on their first save and asked for on every later change, so nobody
 * can read or overwrite someone else's answer just by knowing their number.
 */

var SHEET_NAME = "RSVPs";
var HEADERS = [
  "Updated",
  "Name",
  "Phone",
  "Side",
  "RSVP",
  "People coming with them",
  "Travelling by",
  "From",
  "Arrival",
  "Flight / train no.",
  "Departure",
  "Pickup needed",
  "Room",
  "Token",
];
var COL = {};
HEADERS.forEach(function (h, i) {
  COL[h] = i;
});

var SIDES = { ladke: "Groom's side", ladki: "Bride's side" };
var STATUSES = { attending: "Attending", tentative: "Tentative", declined: "Can't make it" };
var MODES = { flight: "Flight", train: "Train", car: "Car", bus: "Bus" };

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var r = body.rsvp || {};
    var phone = normalisePhone(r.phone);
    var name = clean(r.name, 80);
    if (!phone || !name || !SIDES[r.side] || !STATUSES[r.status]) return json({ ok: false, error: "invalid" });

    var sheet = getSheet();
    var rowIndex = findRow(sheet, phone);
    var existing = rowIndex ? sheet.getRange(rowIndex, 1, 1, HEADERS.length).getValues()[0] : null;
    if (existing && existing[COL["Token"]] && existing[COL["Token"]] !== body.token) return json({ ok: false, error: "taken" });

    var token = (existing && existing[COL["Token"]]) || Utilities.getUuid();
    var room = existing ? String(existing[COL["Room"]] || "") : "";
    var t = r.travel || {};
    var row = [];
    row[COL["Updated"]] = new Date();
    row[COL["Name"]] = name;
    row[COL["Phone"]] = "'" + phone; // keep the leading digits as text
    row[COL["Side"]] = SIDES[r.side];
    row[COL["RSVP"]] = STATUSES[r.status];
    row[COL["People coming with them"]] = (r.companions || [])
      .slice(0, 12)
      .map(function (c) {
        var who = clean(c && c.name, 60);
        var rel = clean(c && c.relation, 30);
        return who ? who + (rel ? " (" + rel + ")" : "") : "";
      })
      .filter(String)
      .join(", ");
    row[COL["Travelling by"]] = MODES[t.mode] || "";
    row[COL["From"]] = clean(t.from, 60);
    row[COL["Arrival"]] = when(t.arrivalDate, t.arrivalTime);
    row[COL["Flight / train no."]] = clean(t.number, 20);
    row[COL["Departure"]] = when(t.departureDate, t.departureTime);
    row[COL["Pickup needed"]] = t.pickup === true ? "Yes" : t.pickup === false ? "No" : "";
    row[COL["Room"]] = room;
    row[COL["Token"]] = token;

    if (rowIndex) sheet.getRange(rowIndex, 1, 1, HEADERS.length).setValues([row]);
    else sheet.appendRow(row);
    return json({ ok: true, token: token, room: room });
  } catch (err) {
    return json({ ok: false, error: "server" });
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var phone = normalisePhone(p.phone);
  if (!phone) return json({ ok: false, error: "invalid" });
  var sheet = getSheet();
  var rowIndex = findRow(sheet, phone);
  if (!rowIndex) return json({ ok: false, error: "not_found" });
  var row = sheet.getRange(rowIndex, 1, 1, HEADERS.length).getValues()[0];
  if (!p.token || row[COL["Token"]] !== p.token) return json({ ok: false, error: "not_found" });
  return json({ ok: true, room: String(row[COL["Room"]] || "") });
}

/** The RSVPs tab, created with a bold, frozen header row the first time a guest answers. */
function getSheet() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = book.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = book.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
  return sheet;
}

/** The sheet row (1-based) holding this phone number, or 0. Searched every time, so sorting the sheet is fine. */
function findRow(sheet, phone) {
  var last = sheet.getLastRow();
  if (last < 2) return 0;
  var phones = sheet.getRange(2, COL["Phone"] + 1, last - 1, 1).getValues();
  for (var i = 0; i < phones.length; i++) {
    if (normalisePhone(phones[i][0]) === phone) return i + 2;
  }
  return 0;
}

/** A 10-digit Indian mobile number from whatever was typed (+91, 0 prefix, spaces), or "". */
function normalisePhone(v) {
  var d = String(v || "").replace(/\D/g, "");
  if (d.length === 12 && d.indexOf("91") === 0) d = d.slice(2);
  if (d.length === 11 && d.charAt(0) === "0") d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
}

/** Plain text, trimmed and capped; a leading = + - @ is escaped so the sheet never reads it as a formula. */
function clean(v, max) {
  var s = String(v == null ? "" : v)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function when(date, time) {
  var d = /^\d{4}-\d{2}-\d{2}$/.test(date || "") ? date : "";
  var t = /^\d{2}:\d{2}$/.test(time || "") ? time : "";
  return d ? d + (t ? " " + t : "") : "";
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
