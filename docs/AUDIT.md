# Koshal & Krishna — Wedding Invitation: Project Audit

Audit of the site as committed in `db39e43` (GitHub `sammmiksha/weddinginvite`, branch `main`).
No source files were changed for this audit.

Method: code review of every component, plus an automated pass in a real browser (headless Chromium) at
**360×780, 390×844, 430×932, 768×1024 and 1440×900**: entering through the envelope, choosing Ladkiwaale,
walking the whole page and measuring horizontal overflow, failed requests, console errors, text under 12px and
tap targets under 40px; then a screenshot of every section at every width (`audit/screens/`, local only).

---

## 1. Project structure

| | |
|---|---|
| Framework | React 19 + TypeScript 5.9 |
| Build | Vite 7 (`npm run dev`, `npm run build` → `dist/`) |
| Styling | Tailwind CSS v4 (`src/index.css`: theme tokens, utilities, component CSS) |
| Android | Capacitor 8 (`android/`, `BUILD-APK.BAT` → `Koshal-Krishna-Invite.apk`) |
| 3D | three.js, only for the petal shower; lazy-loaded chunk |
| Routing | None: one page, sections addressed by id, bottom navigation scrolls to them |
| Entry | `index.html` → `src/main.tsx` → `src/App.tsx` |
| Content | All wording, names, dates, contacts and asset paths in `src/content.ts` |

Asset build scripts (Python, not part of the site bundle): `crest/` (crest artwork), `cover/` (envelope),
`palace/`, `finale/` (couple cut-out), `statue/` (3D statue experiment, not used by the site), `print/`
(print crest).

## 2. Page flow and sections (in order)

| # | Section | Component | What it does |
|---|---|---|---|
| 1 | Envelope | `EnvelopeCover` | Tap to open: seal, flap, card rises, zoom (3s) |
| 2 | Crest + side choice | `CrestHero` | Crest (Shiva–Parvati, K·क monogram), "Ladkewaale / Ladkiwaale" buttons |
| 3 | Invitation | `InvitationScroll` | Rolled parchment that unrolls on scroll; side-specific blessing and names |
| 4 | Date | `DateReveal`, `FloralShower`, `Countdown` | Date reveal, 3D petal shower, countdown |
| 5 | Couple | `CoupleHero` | Arched portrait (`couple-02`) |
| 6 | Events | `Events` | Three day cards with timelines; "Add all events to calendar" (Google Calendar link) |
| 7 | Wardrobe | `Wardrobe` | Patike-style colour stage, six looks, Discover sheet (approved) |
| 8 | Our Story | `Gallery` | Eight captioned hanging frames that swing, slid sideways by page scroll, full-screen viewer |
| — | Guest Photos | `GuestPhotos` | Placeholder page until guest photo sharing is switched on |
| 9 | Weather | `Weather` | Seasonal averages for the three days (static) |
| 10 | Family | `Regards` | Royal panel: Welcome By / Special Request / Maternal Side (approved) |
| — | Venue | `Venues` | Hidden: `venues` in `content.ts` is empty (waiting for venue details) |
| 11 | RSVP | `RsvpSection`, `HostView` | Personal invitation link + SMS code, attending, guests, meal, people, travel, encrypted ticket/PNR, review, confirmation; family view at `#host`. Server in `rsvp/server` (Apps Script + Google Sheet); see SETUP.md. Hidden in builds until `VITE_RSVP_URL` is set |
| 12 | Closing | `Finale` | Full-page close, tap-to-call contacts for both families, Add to calendar |

Always present after opening: `MusicPlayer` (toggle, top right), `BottomNav` (Home · Events · Attire ·
Our Story · Weather · RSVP), `GoldDust` (drifting gold motes), `ScrollThread` (reading-progress hairline).

On hold, not mounted: `PhotoStory` (full-screen story with captions) — kept until the client decides on the
story lines.

## 3. Reusable building blocks

- `SectionHeading` + `Ornament` — eyebrow, title, gold divider used by most sections.
- `Reveal` — fade/rise once in view. `Motion.tsx` — `useInView`, `SplitText` (word/letter reveals),
  `WriteOn`, `CountUp`, `GoldDust`, `ScrollThread`.
- `useScrollProgress.ts` — scroll progress of a section, `pinnedProgress` for pinned sections, `ramp`,
  `useReducedMotion`.
- `calendar.ts` — Google Calendar links for every event.
- `AddAllToCalendar` (in `Events.tsx`) — reused by the Finale.

## 4. Assets

| Kind | Where | Notes |
|---|---|---|
| Background | `public/assets/reveal-bg.webp` (75 KB) | Palace scenery with gold border, fixed behind every section |
| Envelope | `public/assets/envelope/*.webp`, `cover-velvet.webp`, `cover-corner.png` | Preloaded |
| Crest | `public/assets/decor/crest-core.webp` (358 KB), `ganesh.webp`, `elephant.webp` | |
| Couple / album | `public/assets/album/couple-01…04.jpg`, `couple-11…15.jpg` (144–397 KB each), `palace/couple.webp`, `finale/couple.webp` | JPEG |
| Wardrobe posters | `public/assets/wardrobe/*.jpg` (262–357 KB each) | JPEG, 900×1600 |
| Audio | `public/assets/wedding-song.mp3` (**5.6 MB**) | `preload="auto"` |
| Fonts | Great Vibes (self-hosted woff2 59 KB + ttf fallback); Cormorant Garamond and Cinzel from Google Fonts | |

Devanagari: "॥ श्री गणेशाय नमः ॥" and the क of the monogram are part of the crest artwork, and they render
correctly. No other Hindi text on the site.

## 5. Functionality that must be preserved

Envelope opening · side choice (changes the invitation wording and the family page) · scroll unrolling ·
date reveal + petals · countdown · Google Calendar (all events, from Events and Finale) · wardrobe stage
(page scroll slides it sideways on every screen, day pills, Discover) · Our Story frames swing, slid sideways by page scroll + full-screen viewer ·
guest RSVP with travel details and room numbers (Google Sheet) · tap-to-call RSVP for both families · music toggle · bottom navigation · reduced-motion fallbacks ·
Android app build.

There is **no RSVP form** and none is wanted: RSVP is tap-to-call.

## 6. Measured results

| Check | 360 | 390 | 430 | 768 | 1440 |
|---|---|---|---|---|---|
| Horizontal overflow | 0 px | 0 px | 0 px | 0 px | 0 px |
| Failed requests (4xx/5xx) | 0 | 0 | 0 | 0 | 0 |
| Console errors | 0 | 0 | 0 | 0 | 0 |
| Page length (screens) | 13.7 | 13.2 | 12.6 | 16.1 | 16.9 |

(The song shows as an aborted request in every run: the audio element streams it in ranges. Not an error.)

Build: CSS 77 KB (16 KB gzip), main JS 328 KB (104 KB gzip), petal engine 527 KB (138 KB gzip, loaded only when
the date section is reached).

## 7. Problems found

### Mobile
1. **Navigation doesn't fit.** Six tabs at 10px with wide letter-spacing overflow a 360–430px screen: Weather
   and RSVP sit off-screen and can only be reached by swiping the nav sideways, which few guests will discover.
2. **Text too small.** The small-caps labels used everywhere (eyebrows, "Day 01", "Add all events to calendar",
   weather dates, RSVP side labels) are 11px; the nav is 10px; the countdown's "Dates / Month / Year" are 9px.
3. **Small tap targets.** Wardrobe day pills are 32px tall on phones; RSVP call buttons are 39px. Target: 44px.
4. **Empty first screen of the invitation.** Before it unrolls, the scroll is a thin roller in the middle of an
   otherwise empty screen.
5. **Weather is sparse.** A small card with most of the screen empty background.
6. **Safe areas.** The viewport meta has no `viewport-fit=cover`, so `env(safe-area-inset-bottom)` (used by the
   nav) is always 0 on iPhones.
7. **Closing page headline.** The script names sit over "ALWAYS"; on phones the overlap reads as a clash.

### Tablet / desktop
1. **Closing page at 768px:** the couple photo runs behind the groom's-side RSVP names; Bhagirath's and Piyush's
   numbers sit over the photo and are hard to read.
2. **Events use little of the width:** narrow cards (≈400px) with small type in a 1440px screen.
3. **Couple portrait** is small in a large empty field at 1440px.
4. **Weather** card is small for the screen.
5. **Envelope at 1440px:** "You are invited" is small at the top of a large plain maroon field.

### Animation and visual continuity
1. Sections don't flow into each other: most sit on the same cream palace background, then the wardrobe
   switches to a full-colour stage, the family panel to burgundy and the close to deep maroon — each change is a
   hard edge rather than a transition.
2. `GoldDust` (full-screen canvas) animates for the whole visit; it doesn't pause when the page is hidden.
3. The nav uses `backdrop-blur-xl` on a fixed element: costly while scrolling on low-end phones.
4. Otherwise the motion language is consistent: reveals on entry, scroll-driven wardrobe, physics gallery; no
   autoplay carousels; no scroll hijacking; reduced-motion is honoured throughout.

### Performance
1. **Song: 5.6 MB, `preload="auto"`** — downloaded immediately on every visit, on mobile data too.
2. **Photos are JPEG** (album and posters, 120–390 KB each, ~3.4 MB together); WebP at the same quality saves
   roughly 30–50%. They are already lazy-loaded below the fold.
3. JS and CSS are reasonable; the 3D engine is already split out and lazy-loaded.

### Leftovers
`PhotoStory.tsx` (on hold) · `statue/` (3D statue work not used by the site) · `font-options.png` (font preview
sheet) · whole-flower species in `src/floral/geometry.ts` that the petals-only shower no longer uses.

## 8. Requests that don't fit this project (and why)

| Request | Decision |
|---|---|
| RSVP form, submission, confirmation/error states | Not applicable: RSVP is tap-to-call (confirmed) |
| Sage accents | Kept out: green is deliberately avoided in the palette |
| Separate women's / men's outfit reveals | Needs transparent outfit cut-outs per event (not in the assets) |
| Redesign Wardrobe, Gallery, Family | Already redesigned and approved: bug fixes only |

## 9. Implementation plan — one update at a time, each shown for approval

| Update | Scope | Fixes |
|---|---|---|
| **1. Shared foundations** | Type scale (no text under 12px), nav fits all tabs on a 360px phone, 44px tap targets, safe areas, song loads on demand | Mobile 1–3, 6; Perf 1 |
| 2. Opening | Envelope proportions on desktop, crest + side choice polish on phones | Desktop 5 |
| 3. Invitation scroll | Fill the empty first screen, roller proportions and shading, text reveals | Mobile 4 |
| 4. Couple + Events | Larger portrait, events using the width on desktop, larger type, card depth | Desktop 2–3 |
| 5. Colour journey | Gentle background transitions between sections (ivory → blush → maroon) | Continuity 1 |
| 6. Weather | Richer, fuller layout | Mobile 5, Desktop 4 |
| 7. Closing page | Headline overlap, tablet photo behind the RSVP names | Mobile 7, Desktop 1 |
| 8. Performance | WebP photos, compressed song, pause gold dust when hidden, lighter nav on phones | Perf 2, Continuity 2–3 |
| 9. Final QA | All five widths, screenshots of every section, final report | — |

Every update: run it, check 360/390/430/768/1440 in the browser, build, commit and push, then wait for approval.
