# RSVP with SMS verification: setup

Guests respond through a personal invitation link and a 6-digit code texted to their mobile. Answers go to the
family's Google Sheet through a Google Apps Script web app. The family sees them in the **Family view**
(`<site>/#host`) or in the sheet itself.

```
invitation site (React)  ──POST──▶  Apps Script web app  ──▶  Google Sheet (Invitations, Responses, Hosts, Audit log)
   #invite=<token>                  rsvp/apps-script/Code.js       + hidden tabs: _codes, _sessions, _counters
                                          │
                                          └──▶ MSG91 (OTP and confirmation texts, DLT-registered)
```

| Where | What |
|---|---|
| `rsvp/server/src` | The logic: links, codes, limits, sessions, form checks, encryption, host view, clean-up |
| `rsvp/server/gas` | The Apps Script adapter (sheet storage, script properties, MSG91 over UrlFetchApp) |
| `rsvp/apps-script/Code.js` | The built file you paste into Apps Script (`npm run rsvp:build`) |
| `rsvp/server/dev` | Local server for development: in-memory data, texts printed to the console |
| `src/rsvp-schema.ts` | The form's fields, shared by site and server; `sensitive: true` marks encrypted fields |
| `src/components/Rsvp.tsx`, `HostView.tsx` | The guest flow and the family view |

## Settings (environment variables)

Apps Script has no `.env`; its environment variables are **Script properties** (Apps Script editor → ⚙ Project
Settings → Script properties).

| Script property | Required | What it is |
|---|---|---|
| `ENV` | yes | Must be `production`. The server refuses to run otherwise. |
| `SITE_URL` | yes | The invitation's web address, used to build links, e.g. `https://koshal-krishna.example` |
| `OTP_HMAC_SECRET` | yes | Server secret for every HMAC (codes, phone keys, sessions). Created by menu **RSVP → 1**. |
| `FIELD_ENCRYPTION_KEY` | yes | 64 hex characters (AES-256 key) for sensitive fields. Created by menu **RSVP → 1**. |
| `MSG91_AUTH_KEY` | yes | MSG91 → API → Auth key |
| `MSG91_SENDER_ID` | yes | Your 6-letter DLT header, e.g. `KKWEDS` |
| `MSG91_OTP_TEMPLATE_ID` | yes | DLT template id (19 digits) of the verification-code text |
| `MSG91_CONFIRM_TEMPLATE_ID` | no | DLT template id of the confirmation text. Leave it out and no confirmation SMS is sent. |
| `EVENT_END` | no | End of the last function, ISO time. Default `2027-02-16T23:59:00+05:30` |
| `RETENTION_DAYS` | no | Days after `EVENT_END` that sensitive fields are deleted. Default `30` |
| `OTP_PER_HOUR` | no | Codes texted per hour across everyone. Default `200` |
| `OTP_PER_INVITATION_PER_DAY` | no | Codes per invitation link per day, across all numbers tried. Default `10` |

The website needs one build-time variable, in a file `.env.production` next to `package.json`:

| Variable | What it is |
|---|---|
| `VITE_RSVP_URL` | The Apps Script web app URL (`https://script.google.com/macros/s/…/exec`). Not secret. Without it the RSVP card is hidden. |

The development server (`npm run rsvp:dev`) reads `OTP_HMAC_SECRET`, `FIELD_ENCRYPTION_KEY` (both optional; random
keys are made for each run), `RSVP_DEV_PORT` (default 8787), `SITE_URL` (default `http://localhost:5173`) and
`RETENTION_DAYS`. `.env.development` already points the site at it.

**Keep `FIELD_ENCRYPTION_KEY` safe.** Without it, saved ticket/PNR numbers can't be read. Anyone who can edit the
Apps Script project can see the script properties, so share the sheet as **Viewer** with anyone who shouldn't.

## What you must do yourself

These involve accounts, documents and money, so nothing here was signed up for or paid.

### 1. DLT registration (required for any business SMS in India)

1. Register the **Principal Entity** on one operator's DLT portal (Jio, Airtel, Vi or BSNL; one is enough, it is
   shared across operators). You need the entity's PAN/GST or registration documents and a letter of authorisation.
   Some portals charge a one-time fee. Approval usually takes a few working days.
2. Register a **Header (sender ID)**: 6 letters, category *Transactional / Service Implicit*, e.g. `KKWEDS`.
3. Register two **Content Templates** under that header, type *Service Implicit*, exactly as written (the code is
   the variable):

   ```
   Your RSVP verification code is {#var#}. Valid for 5 minutes. Do not share it with anyone.
   ```
   ```
   Your RSVP has been received. Thank you.
   ```

   Note each template's **Template ID**. The texts in `rsvp/server/src/sms.ts` must stay identical to these, or the
   operator will block the message.

### 2. MSG91

1. Create an MSG91 account, add your DLT **Entity ID**, the **sender ID** and both **templates** (with their DLT
   template IDs) in the SMS section.
2. Add SMS credit (roughly ₹0.15–0.25 per text; every guest uses 2–3).
3. Copy the **Auth key** (API → Auth key).

### 3. The Google Sheet and Apps Script

1. Create a Google Sheet. **Extensions → Apps Script**. Delete the sample code, create a file, and paste the whole of
   `rsvp/apps-script/Code.js` (run `npm run rsvp:build` first if you changed anything). Save.
2. **Project Settings → Script properties**: add `ENV=production`, `SITE_URL`, the four `MSG91_…` values, and
   optionally `EVENT_END` and `RETENTION_DAYS`.
3. Reload the sheet. A **RSVP** menu appears. Run **1. Create the secret keys** (authorise when asked).
4. Fill the **Invitations** tab: one row per household with **Name**, **Phone** (10 digits), **Side** and
   **Max guests**. Leave **Id**, **Link** and **Token** empty. **Room** can be filled in any time later; guests
   see it after signing in.
5. Fill the **Hosts** tab: **Name**, **Phone**, and **Can view sensitive** (`TRUE` only for the hosts arranging travel).
6. Run **2. Create invitation links**. Each household gets an Id, a token and its **Link**.
7. Run **3. Turn on the daily clean-up** (deletes sensitive fields after the retention period, clears old sessions).
8. **Deploy → New deployment → Web app**: *Execute as: Me*, *Who has access: Anyone*. Copy the URL.
9. Put it in `.env.production` as `VITE_RSVP_URL=…`, then `npm run build` (website) and `BUILD-APK.BAT` (app).
10. Send each household its own link (WhatsApp is fine; the link alone shows nothing personal).

After changing the script later: **Deploy → Manage deployments → ✏ → Version: New version → Deploy** (same URL).

## Local development and tests

```
npm run rsvp:dev    # RSVP server on :8787; prints demo invitation links, and every "SMS" with its code
npm run dev         # the site, talking to that server (.env.development)
npm run rsvp:test   # all server tests, including a run of the built Code.js against simulated Apps Script
npm run rsvp:build  # rebuild rsvp/apps-script/Code.js
```

The console sender only exists in the development server. It refuses to start when `ENV` or `NODE_ENV` is
`production`, and the Apps Script bundle doesn't contain it (a test checks the built file).

## How the rules are met

| Rule | Where |
|---|---|
| 256-bit invitation tokens, link identifies the invitation only | `newInvitationToken`, `createInvitationLinks` |
| Codes: CSPRNG, 6 digits zero-padded, HMAC-SHA256(scope, invitation, phone, code) only, constant-time check | `crypto.ts` `otpCode`, `constantTimeEqual`; `service.ts` `requestCode`/`verifyCode` |
| 5-minute expiry, single use, new code replaces old | `verifyCode`, `requestCode` |
| 5 wrong tries → 15-minute lock; 30 s between codes; 5 codes per number per day | `service.ts` constants |
| Same reply whether or not the number is listed | `requestCode` (`listed`), tests in `otp.test.ts` |
| 20-minute session bound to one invitation | `openSession`, `guestSession` |
| Attending first, then details; review with masking; confirmation SMS with nothing personal | `Rsvp.tsx`, `CONFIRM_TEXT` |
| Sensitive fields: AES-256-GCM per field, bound to guest and field | `sealField`/`openField` |
| Host view: names, attendance, counts; sensitive needs permission; every view audited | `host.*` actions, **Audit log** tab |
| Deletion N days after the event | `cleanup`, daily trigger |
| No codes, phones or sensitive values in logs or replies | logger calls carry ids/outcomes only; leak test in `rsvp.test.ts` |
