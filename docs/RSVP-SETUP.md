# Switching on the guest RSVP (Google Sheet)

Guests' RSVPs and travel details are saved to a Google Sheet that the family owns. You set this up once, in
about ten minutes, and the website and Android app both use it. Until it is set up, the RSVP card is
**hidden** on the built website and app; `npm run dev` still shows it, so it can be checked first.

## 1. Make the sheet and its script

1. Open [sheets.new](https://sheets.new) with the Google account the family will use. Name it, e.g.
   "Koshal & Krishna — RSVPs".
2. In the sheet: **Extensions → Apps Script**.
3. Delete everything in `Code.gs` and paste in the whole of `rsvp/apps-script/Code.gs` from this project.
   Click **Save** (the disk icon).

## 2. Publish it as a web app

1. Click **Deploy → New deployment**. Next to "Select type", click the gear and choose **Web app**.
2. Set:
   - Description: `RSVP`
   - Execute as: **Me**
   - Who has access: **Anyone**
3. Click **Deploy**. Google asks you to authorise it: choose your account → **Advanced** → **Go to … (unsafe)**
   → **Allow**. (This is your own script; Google shows that warning for any script that isn't published.)
4. Copy the **Web app URL**. It looks like `https://script.google.com/macros/s/AKfy…/exec`.

## 3. Give the URL to the invitation

Create a file named `.env` in the project folder (next to `package.json`) with one line:

```
VITE_RSVP_URL=https://script.google.com/macros/s/AKfy…/exec
```

Then rebuild: `npm run build` for the website, and `BUILD-APK.BAT` for the Android app. The URL isn't a secret
(anyone opening the site can see it), so `.env` can be committed.

## Using the sheet

- A tab named **RSVPs** appears with the first answer. One row per guest, found by their mobile number. A guest
  who changes their answer updates their own row.
- **Room numbers:** type them into the **Room** column whenever they're assigned. Guests see theirs on their RSVP
  page the next time they open it.
- Sort, filter and colour the sheet freely. Don't rename the **RSVPs** tab or its header row, and don't edit
  the **Token** column: it's what lets each guest (and only them) change their own answer.
- If a guest answers from a new phone, the sheet asks them to call the family rather than overwrite the row.
  To let them start over, delete their row.

## Changing the script later

After editing the script: **Deploy → Manage deployments → ✏ (edit) → Version: New version → Deploy**. The URL
stays the same, so nothing needs rebuilding.
