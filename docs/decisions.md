# Foodlog – Decisions, ideas and fixed choices

Part of the Foodlog project docs — see `CLAUDE.md` for the working rules
and the section map (section numbers are the same across all files).

## 11. Decisions and ideas

### 11.1 Decided against (and why)

- **Automatic backup via a GitHub Action** (a weekly CSV snapshot in the
  data repo) — dropped 2026-10: every save is already a commit (full
  version history), Settings → History can bring back deleted
  restaurants, and a snapshot inside the same repo wouldn't protect
  against losing the repo or account anyway. An off-site copy is the
  occasional **Download CSV** (Section 9.12)
- **Price level** (€–€€€) — removed 2026-10: price is part of the single
  overall rating; anything worth saying goes in the comment
- **Separate category field** — tags double as categories
- **Google Maps link / address fields on the New form** — removed 2026-10;
  locations come from the map (address search, tap), Google links only
  from the import
- **"Not on OSM" mark** in Find locations — tried and dropped 2026-10;
  such places are placed via Choose on map + pasted address
- **Exporting to a Google Maps list** — impossible (Section 9.11)
- **Navigation inside the app** (2026-11) — even drawing a route would
  need a routing service, a new external service receiving the user's
  position and destination (the free public ones are for testing only);
  turn-by-turn would mean rebuilding a navigation app. The map popup's
  **Navigate** button hands over to Google Maps instead

### 11.2 Ideas, not planned yet

- A JSON backup download (and restoring from such a file) as a complete
  off-site copy — the CSV export can't be imported back
- Decoding Plus Codes ("GC5W+XX Berlin"), so they can be searched
- Bringing back a single deleted visit from History
- A nicely formatted plain-text export for sharing recommendations

## 13. Assumptions and fixed choices (adjust here directly if needed)

- **Meaning of the stars** (shown under the star picker, `RATING_LABELS`
  in `render.js`, decided 2026-10): 0 no recommendation (everything
  between not good and disgusting), 1 okay, 2 good, 3 very good,
  4 excellent, 5 flawless. Lines up with the Google import's N/10
  conversion (≤5 → 0, 6 → 1 … 10 → 5)
- Stars are whole numbers (0–5), no half stars, and deliberately a single
  overall rating with no sub-dimensions; no price level
- The list always shows all 5 stars (filled up to the rating, the rest
  as grey outlines), so a real 0 reads differently from a wishlist place
- One JSON file as the "database" (Section 8), no file per entry
- A restaurant is identified by its `id`; the same place entered twice
  shows up as two restaurants until merged — duplicate detection flags
  this but never merges automatically
- Worldwide use: no fixed home area anywhere; searches use the visible
  map area as a hint, Find locations asks for an area per run
- The rating chart is hand-rolled SVG, not a charting library, to avoid a
  new dependency (Section 4.1)
- Repo names: `foodlog` (app, public) and `foodlog-data` (data, private)
- The app has a `manifest.json` and icons so it can be added to a phone's
  home screen (standalone display, no browser chrome). Deliberately no
  service worker (the app needs live network access anyway, so offline
  support isn't worth the complexity) — known trade-off: an installed
  home-screen icon can keep running a stale cached `app.js` after an
  update. The update banner (Section 9.14) usually handles it; if a
  home-screen install still misbehaves after a deploy, remove and re-add
  the icon before assuming new code is broken
- Phase 1 (just the user) has been in **real use since 2026-10-25**:
  existing data must be protected (Section 2.1)

