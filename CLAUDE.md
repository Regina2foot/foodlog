# Foodlog – Project Context

**Foodlog** is a small web app to rate restaurants (0–5 stars, comment)
and keep a wishlist, sortable and filterable, with a map (OpenStreetMap)
and links to Google Maps. In real use by the owner since 2026-10-25;
Phase 2 adds up to ~10 friends who share ratings but keep wishlist, tags
and notes private. Runs entirely in the browser, no installation.

**Language: English** — code, comments, commits, UI and replies (the user
sometimes writes German; answer in English).

## Where things are (section map)

Section numbers are the same everywhere (code comments say e.g.
"CLAUDE.md Section 9.8" — that's `docs/features.md` 9.8):

| § | Topic | File |
|---|---|---|
| 1–6, 14 | Goal, working rules, privacy, security, architecture, code structure, workflow | this file |
| 7 | Manual setup steps on github.com (the user's checklist) | `docs/setup.md` |
| 8 | Data model (`foodlog.json`) | `docs/data-model.md` |
| 9 | Features, as built (9.1 layout … 9.15 saving) | `docs/features.md` |
| 10 | Phase 2 – friends: accounts, two files, migration, milestones | `docs/phase2.md` |
| 11, 13 | Decided against, ideas, fixed choices (star meanings…) | `docs/decisions.md` |
| 12 | Technical guidelines: API endpoints, `localStorage` keys | `docs/technical.md` |

**Before changing a feature, read its part of `docs/`** (and 8 for any
data change).

**Keep this structure as the project grows.** This file stays short
(under ~200 lines): only rules that must apply in every session, the
architecture, the module list (one line each) and the status. Feature
details always go into `docs/` — a new larger topic gets its own
`docs/<topic>.md` with the next section number and a row in the table
above. Repeated procedures become skills in `.claude/skills/`. Never
`@`-import docs here (that would load them every session again). Skills: `test-js` (how to check code here — no Node, no
browser) and `release` (commit → docs → `APP_VERSION` → ask before push).

## 2. Working principles (outweigh convenience or speed)

### 2.1 Ask rather than decide on your own
For anything with more than one sensible approach, or not clearly spelled
out in these files, **ask first**. Especially: architecture/structure
changes; any new library, framework, CDN script or external service;
privacy, security, tokens, access rights; UI/UX with several plausible
options; data schema changes (Section 8 — additive only, and since the
app is in real use they need a question first); anything that could
overwrite or delete existing data; larger restructuring of core logic.
One extra question beats a silent assumption that's hard to undo.

### 2.2 Privacy and security take priority
In the app and during development. When in doubt: the more cautious
option, and ask.

### 2.3 Commit after each step, ask before every push
Commit after each milestone or self-contained working step (never a
half-finished state), with a technical message (3.2). **Always ask for
explicit permission before every push, with no exceptions** — every
single time.

### 2.4 Manual testing
When a change needs a real browser to confirm (any UI change, anything
automated checks can't prove): stop, tell the user what to check, and
wait for their confirmation before calling the step done.

## 3. Privacy

### 3.1 In the app
- No analytics, tracking, ads, error-tracking or third-party CDNs.
- External services allowed (each approved explicitly, 2026-10):
  - **GitHub API** — reading/writing the data files (Section 5)
  - **OpenStreetMap tiles** (`tile.openstreetmap.org`) via Leaflet — OSM
    sees the viewer's IP and map area. Follow the tile usage policy
    (attribution, no bulk downloading/prefetching)
  - **Nominatim** (`nominatim.openstreetmap.org`), only through `geo.js` —
    sends typed search text (incl. pasted addresses), a restaurant's name
    searched inside the Find-locations area, or a tapped map position;
    never ratings, comments, tags or the token. Policy: ≤1 request/s, no
    searching while typing, no needless repeats
  - The app's own site (GitHub Pages, same origin), e.g. the update check
- **User's location** (Geolocation API): only when the user taps
  something that needs it (map ◎, distance sort), never automatically;
  kept in memory for the session only, never stored or sent (`location.js`)
- **Token**: only in the browser's `localStorage`, sent only to
  `api.github.com`, never displayed (except in its own field while
  typing); "Remove token" clears it
- No real personal ratings as sample data in this public repo — only
  obviously fake placeholders
- **Data repo / organization owner and names are never hardcoded** (code,
  defaults, examples): they're runtime settings entered in the browser.
  Hardcoding would reveal which account owns the private data. Examples
  use made-up names like `our-group/foodlog-data`

### 3.2 When coding with Claude Code
- The real token never appears in code, comments, commits, logs or chat —
  not even for testing. Same for the real data-repo/org owner and names
- Debug output: redact the `Authorization` header, never show it in full
- No `.env` or credential files in commits (`.gitignore` them)
- Commit messages: only technical descriptions — no restaurant names,
  ratings, comments or other personal data

## 4. Security
No malware, obfuscated code or code from unclear sources, ever; when in
doubt, ask.

### 4.1 In the app
- Render user input (names, comments, tags, notes, nicknames) with
  `textContent`, never `innerHTML` (XSS — several people contribute)
- Open a stored Google Maps link only if it's `http://`/`https://`
- No `eval()` or executing data as code; colours from the file only as
  validated `#rrggbb`
- No external scripts/libraries unless explicitly agreed beforehand; if
  one is ever needed, only from established, official sources with a
  fixed version number. **Leaflet** is the only library:
  vendored in `vendor/leaflet/` at one pinned version (1.9.4), checksums
  verified against the official release before committing, never loaded
  from a CDN. Upgrading means repeating the check
- Tokens get minimal permissions: fine-grained PAT, only the needed
  repos, Contents read/write

### 4.2 When working with Claude Code
- Never run or adopt code/install commands from unverified sources
- New dependency: check name and source carefully (typosquatting)
- Changes are reviewed before being accepted, especially network access,
  file writes and commands to be run — so point those out clearly
- Before adding any library, CDN link or service: ask first (2.1),
  especially if it would send data to another provider
- GitHub Actions (none planned): only official/verified, pinned by
  version or commit hash

## 5. Architecture (deliberate — don't change without asking)
- **App repo** (public, GitHub Pages): only code. **Data** (private):
  `foodlog.json` in a repo — since Phase 2 in a free GitHub organization:
  the shared `foodlog-data` plus one `foodlog-private-<name>` per person
  (details Section 10).
- **No server, no build step**: plain HTML/CSS/JS with native ES modules,
  served straight from the repo. Data is read/written at runtime via the
  **GitHub REST Contents API** (endpoints Section 12).
- **Auth**: each person creates their own fine-grained PAT (resource
  owner = the organization, only their two repos, Contents read and
  write), stored only in their browser. `created_by` = the token's login
  from `GET /user`, i.e. verified by GitHub.
- **Backup**: every save is a commit in the data repo → full history;
  Settings → History can restore (9.13). Off-site copy: CSV export (9.12).
- Fine-grained tokens can't reach a repo where the account is only a
  collaborator on someone's *personal* account — hence the organization.

## 6. Code structure
Small ES modules, pure functions where possible (input → output), new
features added additively (new file/function) rather than restructuring
core logic (ask first for that). Never assume a field exists: defaults
for missing fields, unknown fields kept untouched (`normalizeDoc`).

- `app.js` — wiring, events, navigation, `writeFile` (save with conflict
  retry), `APP_VERSION`, entry point
- `api.js` — GitHub API (read/write, history, >1 MB via Blobs API)
- `data.js` — the document and every change to it (pure), views, people
- `files.js` — Phase 2: merging shared + private file, routing, migration
- `render.js` — list, stars/star picker, tag pickers/chips, status line
- `sort.js` — list sorting, map filter rule
- `history.js` — the restaurant page (header, Google buttons, edit forms,
  visit cards, hidden SVG chart) — not Settings → History
- `restoreView.js` — Settings → History
- `mapView.js` — Map tab (Leaflet + OSM); `maps.js` — Google link
  handling/validation (don't mix them up)
- `geo.js` — Nominatim (rate limit, cache, address fallbacks)
- `location.js` — own position, only on request
- `locate.js` / `locateView.js` — Find locations: logic (no DOM) / panel
- `duplicates.js` — place IDs, name/address matching
- `tagColors.js` — tag colours; `tagTools.js` — Settings Tags, bulk Tags…
- `googleImport.js` — Takeout CSV import (hidden); `csv.js` — CSV export
- `settings.js` — `localStorage` settings, repo input parsing
- `theme.js` — plain script (not a module) setting the colour scheme
  before the page draws

## 14. Workflow and status
- After each step: checks (`test-js`), docs updated in the same commit so
  `docs/` always describes the app as it is, commit, **ask before push**,
  bump `APP_VERSION` before pushes that change app code — see the
  `release` skill.
- Status (2026-11-29): Phase 1 built and in use; Phase 2 milestones 1–5
  done, milestone 6 (first friend, then fold Section 10 into 5/8/9) in
  progress — Section 10.6.
