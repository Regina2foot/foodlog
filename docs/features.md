# Foodlog – Features

Part of the Foodlog project docs — see `CLAUDE.md` for the working rules
and the section map (section numbers are the same across all files).

## 9. Features (the app as built)

### 9.1 Layout and navigation

- The phone is the main use case; the same layout works on a laptop (page
  capped at 900px wide). Everything must fit a ~360px-wide screen without
  sideways scrolling; don't block zooming to "fix" overflow — make content
  fit instead
- Header: logo, then top right a ↻ refresh icon and a ⚙ **Settings**
  button (both inline SVG, no icon library; the gear is hand-drawn: one filled
  shape with 8 teeth and a hole). Settings moved out of the tab bar 2026-11-29 (a tab
  wasn't intuitive); the ⚙ is highlighted while Settings is open and it
  behaves like a tab for the back button. Tabs, one screen at a time:
  **List** (start tab) · **Map** · **New**. Import and export live in
  Settings (9.13). A status line under the tab bar is
  visible on every tab; an update banner appears there when needed (9.14)
- **Welcome page** (2026-11-29): while no data repo or token is set
  (`hasCompleteSettings`) — or the last load failed because of the setup
  (401 wrong/expired token, 403 no permission, 404 repo not found or no
  access; not network errors), until a load succeeds (`welcomeNeeded`) —
  the List tab shows "Welcome to Foodlog" instead
  of the list — one line on what's shared and what stays private, then
  five short steps (GitHub account and send the username; accept the
  invitation; get the two repo names, e.g. `our-group/…`; create a token
  — pointing to Settings → Data repo & token → "What is this and how do I
  get one?", the only place the token steps are written; enter it all in
  Settings and set a nickname) and **Open Settings** (opens that section
  and its token help). Deliberately short (the user's wish), generic, no
  real names since the app is public — so the app link alone is enough
  to send a friend
- **Phone back button**: the list is the "home" history entry; opening a
  restaurant or another tab adds exactly one entry (further navigation
  replaces it), so back returns to the list, and back from the list leaves
  the app. In-app "back to list" actions use `history.back()` so history
  stays in step
- **Look** (2026-11): three colour schemes, chosen in Settings → Colour
  scheme, per device (`localStorage` `foodlog_theme`):
  - **Foodlog** (default): wine-red text (`#722f37`) on butter yellow
    (`#fdf0b2`), light cream (`#fff9dd`) for input fields, buttons and
    map popups; filled stars, lines and danger buttons in wine red
  - **Light**: black text on white, gold stars, red danger buttons
  - **Dark**: white text on black (`#121212`), gold stars, red danger
    buttons
  Each is a set of CSS variables per `:root[data-theme=…]` at the top of
  `style.css` (`--text`, `--bg`, `--surface`, `--border`, `--accent`,
  `--star-*`, `--danger-*`, `--error`, `--map-btn-text`). `js/theme.js`, a
  plain script in `<head>`, sets `data-theme` (and the browser bar colour)
  before the page is drawn, so it never flashes the wrong colours; the
  phone's own dark mode is not followed. Map tiles and markers look the
  same in every scheme. Logo (`icons/logo.svg`): a wine-red fork and a pair of
  chopsticks standing side by side on butter yellow; the PNG icons and `favicon.ico` are rendered
  from it (home-screen icons square, as phones round them themselves;
  plus `icon-maskable-*.png`, `"purpose": "maskable"` in the manifest,
  with the drawing shrunk into the central safe circle — without them
  Android shows the icon small on a white circle)
- Installable on a phone's home screen (`manifest.json`, icons; no service
  worker — see Section 13)

### 9.2 List

- View switch **Rated / Wishlist**, plus **Archived** only when enabled in
  Settings (9.10). Rated = has visits, Wishlist = none; archived ones are
  only in their own view
- Columns (fixed widths for the small ones, so the name gets the rest):
  Rated and Archived — select, name, rating (all 5 stars, filled up to
  the rating), tags (coloured dots, max 3 + "+N"), "Last edit" (latest
  visit's date), and on screens ≥640px the latest comment (or the
  restaurant's note). Wishlist — select, name, tags, "Added" (created_at)
- Sorting per view, each remembered while the app is open: Rated by
  rating (default, best first) / name / date / distance; Wishlist by name
  (default A→Z) / date added / distance; Archived by name (default) /
  rating / date / distance
- **Distance** sort (2026-11): nearest first; choosing it is the tap that
  asks for the user's position (`location.js`) if there's none yet. The
  date column then shows the distance ("350 m", "2.4 km"); restaurants
  without a location go last. A small ◎ next to the sort updates the
  position
- **City filter** (2026-11): a dropdown "All cities / <city> (n) / No city
  known (n)", only shown when the current view has more than one; the
  city comes from the stored address (`cityOf` in `data.js`: the last part
  before the country without digits — addresses come from Nominatim in
  the form "Street 12, City, Country"). Combines with the tag filter and
  name search; hidden in the duplicates view
- **Several people** (2026-11, Section 10): the rating column shows the
  stars, or — when several people rated a place — their average as a
  number, "4.3★ (3)" (average of each person's *latest* rating · people;
  `buildRatingDisplay`). Sorting by rating and the map's star chips use
  it (rounded for the chips). A **Person** dropdown next to City
  (Everyone · "<my nickname> (me)" · each person by nickname; only once a second person has
  rated something, not in Wishlist): one person = only the places they
  rated, with their latest rating, date and comment
  (`withShownRating` in `data.js`). Shared with the map's dropdown
- **Tag filter**: a row of chips (one tag at a time, only tags in the
  current view); the chips double as the colour legend
- **Name search** above the list: filters by restaurant name while typing,
  ignoring case and accents; Enter just closes the keyboard
- **"Show possible duplicates"** switch: only suspected duplicates, across
  Rated and Wishlist (and Archived), in the four categories of 9.8, each
  under a heading, groups separated by a line
- **Bulk actions** on ticked rows (checkbox per row + "select all
  visible"; the selection clears whenever the visible set changes):
  **Tags… (n)** (9.9), **Merge selected** (2+, confirmation),
  **Not the same** (2+, only in the duplicates view; remembers them as
  different), **Delete selected** (confirmation; restaurants *and* all
  their visits). Each is one write / one commit
- Tapping a row opens the restaurant page (9.4) inside the List tab

### 9.3 New restaurant (New tab)

- Fields: **Name** (required); location line ("No location yet" /
  "📍 address") with **Set location on map** (map pick mode, search
  pre-filled with the name; paste an address there if needed, 9.6) and
  **Remove location**; **Tags** (checkbox picker of existing tags + a
  small "+ New tag" button that opens a text box); **Note about this
  place**; **"Haven't been yet (add to wishlist)"** — when unticked:
  **Rating** (star picker, the meaning shown underneath, e.g. "3 – Very
  good", Section 13), **Comment on this visit**, **Visit date** (default
  today)
- No Google Maps link field and no address field (both removed 2026-10:
  locations come from the map, Google links only from the import)
- Saving creates the restaurant (+ its first visit unless wishlist). If it
  looks like an existing restaurant (9.8), a warning appears first, saying
  which list the match is in (Rated/Wishlist/Archived) and why (same
  place / similar name, same spot / similar name), with up to 3 matches:
  **Add as another visit to "X"** (or, for a wishlist entry, **It's "X" —
  keep that one**, which brings tags/note over), **Save separately**
  (remembered via `not_same_as`), **Cancel**
- Opening the New form from the map ("Add as new restaurant") pre-fills
  the name (if the spot is a named venue) and the location

### 9.4 Restaurant page

- Opened from a list row or a map popup; "← Back to list" at the top
- Header: name; "Archived (closed) since …" note if archived; tag chips;
  note; location line ("📍 address" / "Location set" / "No location yet")
  with **Show on map** (located and not archived; centres the map on its
  marker and opens its popup, clearing map filters that would hide it) and
  **Set location** / **Change location** (map pick mode, 9.6)
- **Two Google Maps buttons**, so they can be compared
  (`googleMapsLinksFor` in `maps.js`): **Google Maps (address)** — a
  Google Maps search for name + address; without an address it uses the
  coordinates or just the name, and the label says "(position)" /
  "(name)". **Google Maps (saved link)** — only when a safe
  `google_maps_url` is stored (from the import). Both just open a link;
  the app never calls a Google service
- **Edit restaurant**: name, tags, note; **Save** / **Cancel** /
  **Archive (closed)** or **Unarchive (open again)** (no confirmation,
  9.10) / **Delete restaurant** (confirmation; deletes its visits too)
- Rating-over-time chart (hand-rolled SVG: 0–5★ axis, visit dates, only
  when there are visits) — **hidden since 2026-11-29** (too complicated
  for now; `SHOW_RATING_CHART = false` in `history.js`, code kept)
- **Several people** (2026-11): a line with each person's latest rating
  and the average ("Max (me) 5★ · Anna 4★ — average 4.5★") when 2+ rated
  it — my own name is always my nickname (or login) plus "(me)";
  each visit card shows whose it is; **Edit/Delete only on my own
  visits** (also checked when saving); **Delete restaurant** is disabled
  (with the reason) when friends have rated it — archive instead; on a
  shared restaurant I haven't rated: **Add to my wishlist** / **Remove
  from my wishlist** (my private file's `wishlist`)
- Visits, newest first, one two-line card each (date, stars, Edit/Delete;
  then the comment). **Add visit** / **Edit** opens a visit form: rating
  (with meaning), comment, visit date. Delete asks first

### 9.5 Map tab

- Leaflet 1.9.4 (vendored, Section 4.1) with OpenStreetMap tiles and
  attribution. Zooms to fit all markers the first time it's shown; after
  that the view stays where the user left it
- Top to bottom: pick-mode banner (9.6), search bar + result list (9.6),
  summary line ("All N restaurants are on the map" / "x of N have a
  location…" / "x of N match the filter…"), the Find locations panel
  (9.7), filters, the map, legend ("Rated · Wishlist · colours = tags ·
  Tap the map to add a place there")
- **Markers** (`mapView.js`): one per located, non-archived restaurant
  that passes the filter — a small **pie in the colours of all its tags**
  (same order as the list's tag dots; grey without tags); rated = solid,
  wishlist = ring with a white middle (`L.divIcon` + CSS
  `conic-gradient`; colours are validated `#rrggbb` values, never other
  user text). Tap →
  popup: name, stars, tag dots, **Open** (→ restaurant page) and
  **Navigate** (Google Maps directions to the marker's exact position,
  `googleDirectionsUrl`; just a link). Tapping a marker never triggers a
  map-tap lookup
- **Own location** (2026-11): a **◎** button under the zoom buttons asks
  for the position (only then, Section 3.1) and shows it as a blue dot
  with a faint accuracy circle, centring the map on it. The dot stays
  while the app is open (also updated by the list's distance sort)
- **Person** dropdown above the filters (same choice as the list's, 9.2):
  one person = only the places they rated (my wishlist hidden meanwhile)
- **Filters** (kept while the app is open; `matchesMapFilter` in
  `sort.js`), two horizontally scrolling chip rows: rating chips **All ·
  5★ · 4★ · 3★ · 2★ · 1★ · 0★ · Wishlist** — any combination, judged by
  the latest visit, "All" = no rating filter; tag chips — several at once
  (a restaurant shows if it has any of them), "All tags" clears. Archived
  restaurants never appear on the map

### 9.6 Places and locations (Nominatim, `geo.js`)

- All Nominatim traffic goes through `geo.js`: requests are serialized and
  spaced ≥1.1 s apart, identical requests are answered from memory (per
  app session), searches only run on submit, never while typing
- **Map search bar**: results as a list under the bar and as grey
  markers, at most 8. **Biased toward the area visible on the map** but
  not limited to it, so places anywhere in the world can be found (pan
  there, or add the city). No fixed search-area setting
- **Pasted addresses** in the search bar (e.g. from Google Maps; Google's
  full share text "name / address / link" works too). For text with a
  number in it, simpler versions are tried in turn when the full text
  finds nothing precise (`searchVariants` / `searchWithFallbacks`):
  1. as pasted, minus link lines, Plus Codes, "〒", line breaks
  2. cleaned: district additions dropped ("12045 Berlin-Bezirk Neukölln"
     → "12045 Berlin"), floor/suite parts dropped, house-number ranges
     cut ("21-24" → "21"; postal codes like "100-8111" untouched),
     Italian province codes dropped ("Roma RM" → "Roma"), a lone house
     number joined to its street ("Piazza del Colosseo, 1")
  3. without a leading name/building part (a first part without digits)
  4. street + postal code, 5. street + city
  Never a city alone (every version keeps a number), so a bad address says
  "not found" instead of landing in the town centre. A result that's only
  a street/area (`highway`, or `place`/`boundary` other than `house`)
  counts as vague: later versions are tried first, and if nothing better
  turns up it's shown with "check the position". Place names (no digits)
  are only searched as typed. Checked live with landmark addresses in
  Berlin, Rome, Amsterdam, Washington and Tokyo. A Plus Code alone can't
  be looked up (would need decoding) — tap the map instead
- Search results keep a name and `osm` reference only if they're a venue
  (OSM category amenity/shop/tourism/leisure): a building or address
  point isn't the restaurant, and two restaurants in one building must not
  look like the same place
- **Tapping the map** (not a marker): reverse lookup of that spot. Only if
  the nearest object is a venue are its name, `osm` and exact coordinates
  used; otherwise only the address, with the tapped coordinates and no
  name (a street name would be a wrong restaurant name)
- Choosing a result or tapping shows a red candidate marker with a popup
  whose button depends on the mode: **Add as new restaurant** (normal) →
  New form pre-filled; **Use this location** (picking for the New form);
  **Use as location of "X"** (picking for a restaurant — saves lat/lng,
  address and osm, then returns to its page, or stays on the map when it
  came from Find locations)
- **Pick mode** shows a banner "Choose the location of …" with Cancel;
  leaving the Map tab ends it
- The Google import takes coordinates from long Google links when present
  (`!3d…!4d…` preferred, else `@lat,lng`) — offline, no service involved

### 9.7 Find locations (`locate.js` logic, `locateView.js` panel)

- For restaurants without a location — mostly right after an import,
  since Google exports carry no coordinates. A button under the map's
  summary line: "Find locations for N restaurant(s)…"; archived ones are
  never included
- Setup asks **where these places are** (free text, e.g. "Berlin",
  "Tokyo"; the last value is suggested, `localStorage`
  `foodlog_locate_area`, never hardcoded) and **which restaurants** (all
  without a location, or one tag, e.g. one imported list). The area is
  looked up once (`findArea`, its bounding box); then each restaurant,
  sorted by name, is searched **only inside that box** (`bounded=1`)
- Searches tried in turn (`searchPlan`): the name as stored; the part
  before " - ", "(", ","; without generic words ("Melt Cafe Creperie" →
  "Melt Creperie"); compound words split at the area's name or a common
  food word ("Berlinburger" → "Berlin burger"); dropping words from the
  end one at a time ("Burgermeister Schlesisches Tor" → … →
  "Burgermeister")
- **Careful by design — never guesses** (a wrong automatic location is
  worse than none):
  - a result only counts if it's a *venue* whose name agrees with the
    full name (`namesAgree`: equal ignoring spaces, or `namesMatch` from
    duplicate detection)
  - exactly one such venue → accepted; several (a chain) → never chosen
    automatically
  - if words were dropped, they're looked up as a place in the area; if
    they are one, only a match *there* counts (within 800 m of a
    station/street/building, or inside a district's bounds), with one
    extra search limited to that spot because a chain can have more
    branches than one search returns. If they aren't a place
    ("Stammhaus"), a match is accepted only if it's the only one in the
    area and the name hasn't already shown up as a chain
  - checked live in Berlin: Melt Cafe Creperie → "MELT Crêperie",
    Berlinburger International → "Berlin Burger International",
    Burgermeister Schlesisches Tor → the branch at the station (of 8+)
- Accepted matches are saved in batches of 20 (one commit each, plus the
  rest at the end or on Stop), never overwriting a location set meanwhile
- Everything else goes to the **review list** ("n possible matches" or
  "not found in …", up to 5 candidates): tap a candidate (saved right
  away), **Choose on map** (pick mode with the candidates as grey markers;
  returns to the Map tab), **Open entry** (its page, e.g. to delete or
  archive a place that can't be found), **Skip**. A restaurant OSM doesn't
  know by name can still be placed via Choose on map by pasting its
  address (a "Not on OSM" mark was tried and dropped, 2026-10)
- Progress "Checking i of n: name", counters, **Stop** any time; **Run
  again** continues with what's left (located ones drop out; skipped ones
  only come back with a different area or after reopening the app; ones
  still in the review list aren't searched twice). A failed search
  (offline, service refusing) stops the run with a message. Unfound
  restaurants take up to ~8 searches, i.e. several seconds each

### 9.8 Duplicate detection (`duplicates.js`, pure functions)

- Building blocks:
  - **same place**: identical Google link, the same Google place ID in two
    different long links (`!1s0x…:0x…`, `ftid=`, `?cid=` — all normalized
    to the CID), or the same `osm` reference. Reliable
  - **similar name**: compares the important words, ignoring case,
    accents, punctuation, apostrophes and generic words (Restaurant, Café,
    Bar, Pizzeria, Trattoria, articles…): every important word of the
    shorter name must appear in the other, in any order, with a small typo
    tolerated in longer words (1 edit from 5 letters, 2 from 8); fewer
    than 4 important letters never match
  - **same address** (2026-11): both stored addresses agree once
    normalized, without the country — only counted when the street part
    has a house number ("Street, City" alone would match a whole street);
    if either has no address, both positions within 20 m. With two
    *different* addresses positions don't count (neighbouring shops can
    be 10 m apart)
- **Duplicates list** (`findDuplicateSections`, 2026-11), four categories
  in this order, each pair in exactly one:
  a) **similar name, same address** (or same place) — almost certainly
  the same; b) **same address, different name** — quite likely the same
  (not when both have different Google place IDs / `osm`, i.e. two known
  venues in one building); c) **similar name, different address** —
  probably different, e.g. branches of a chain; d) **similar name, no
  location to compare**. Within a category, matches are grouped
  transitively; a restaurant can appear in more than one category
- **Warnings on create (9.3) and in the import (9.11)** use the older
  matcher (`createMatcher`) and stay as they were (decided 2026-11 — "same
  address, different name" would be noise there, e.g. food courts):
  *same place*; *similar name, same spot* (within 60 m); *similar name*
  (only a hint) — never when both have different Google place IDs (or
  both `osm`) or are more than 300 m apart
- Never a match anywhere: pairs marked different (`not_same_as`)
- Short share links (`maps.app.goo.gl/…`) carry no place ID and can't be
  resolved without contacting Google, so they only match by name
- Nothing is ever merged automatically

### 9.9 Tags

- **Colours** (`tagColors.js`): stored in the data file (`tag_colors`,
  Section 8) once assigned, so adding a tag never shifts the others and
  every device shows the same ones (until 2026-11 they were computed from
  the tag order, and a new tag on an old restaurant shifted all later
  colours). Every save (`writeFile` in `app.js`) stores a colour for each
  tag that has none — before applying the change, so not-yet-stored
  colours are frozen as they were shown, and after it, for new tags. A
  tag without a stored colour gets the first **automatic** colour that
  doesn't *look like* one already in use (`colorsLookAlike`: "redmean"
  RGB distance below 85; the swatches are all ≥90 apart): first the 16
  preset swatches in a high-contrast order (`AUTO_ORDER`), after those
  colours spread around the colour wheel by the golden angle plus a 3-step
  lightness cycle. Tags without a colour are served in order of first
  appearance (earliest `created_at` of a restaurant carrying the tag, then
  by name). Used for list dots, filter chips, map pies, detail chips and
  the pickers. Stored values are only used if they're `#rrggbb` (they end
  up in CSS)
- **Tag picker** (New form, Edit restaurant): checkboxes of all existing
  tags plus "+ New tag"
- **Bulk "Tags… (n)"** on ticked rows: every tag with a checkbox showing
  whether all (checked), some (dash, "n of m") or none of the ticked
  restaurants have it; tapping cycles all → none → back to "some" (= leave
  as is, only for tags that started that way); "+ New tag" adds one as
  "all". Apply writes only the changed tags in one commit; changing the
  selection closes the panel
- **Settings → Tags**: every tag with colour and restaurant count,
  **Rename** and **Delete**. Tapping a tag's dot opens 16 preset swatches
  (`PALETTE`; ones that look like another tag's colour have a white dot
  inside, choosing them anyway is allowed) plus **Automatic** (the first
  automatic colour unlike all others); a choice is saved right away. Renaming to an existing tag merges the two
  (confirmation first). Delete removes the tag everywhere, never the
  restaurants. The list's tag filter, the map's tag filter and the New
  form's selection follow the change. A renamed tag takes its colour
  along (merged into an existing tag: that tag's colour stays); a deleted
  tag's colour is freed

### 9.10 Archive (closed restaurants)

- Restaurant page → Edit restaurant → **Archive (closed)** sets
  `archived_at` (no confirmation — **Unarchive (open again)** undoes it)
- Archived restaurants keep all their visits but leave Rated/Wishlist, the
  map and Find locations; their page says "Archived (closed) since …"
- Deliberately low-key: only when **Settings → Archive → "Show archived
  (closed) restaurants as a third list"** is ticked (`localStorage`
  `foodlog_show_archived`, off by default) does the List get the
  **Archived** view
- Duplicate detection still includes them (warnings say "in your Archived
  list"), so a closed place isn't re-added by accident

### 9.11 Import from Google Maps (`googleImport.js`)

**Hidden since 2026-11-29** (`SHOW_GOOGLE_IMPORT = false` in `app.js`):
it was for the owner's one-time move to Foodlog and is too complicated
for friends. The code stays as described below; setting the constant to
`true` (and pushing) brings the Settings section back.

- Google offers no API for saved lists, so the import takes a Google
  Takeout "Saved" export: one CSV per Maps list, picked in Settings →
  Import from Google Maps (step-by-step instructions shown there; the file
  button is the app's own English "Choose CSV file…", because the
  browser's native one follows the phone's language). Parsed
  entirely in the browser
- Handles both delimiters (";" and ","), German or English headers
  (`Titel/Notiz/URL/Tags/Kommentar` vs. `Title/Note/URL/Tags/Comment`)
  and a non-UTF-8 file (falls back to Mac OS Roman)
- A place's Note is parsed for a leading `N/10` rating → stars: 0–5/10 →
  0, 6/10 → 1 … 10/10 → 5 (not a halving scale). With a rating it becomes
  a restaurant **plus a visit** whose comment is the note kept verbatim
  (incl. "N/10") plus the Comment column; `visited_at` = the import date
  (the export has no visit date). Without a rating it becomes a
  **wishlist** restaurant with the note as its `note`
- The file's Tags column and the optional **"Tag these imports with"**
  field go onto every restaurant (auto-filled from the file name minus
  `.csv`, editable) — the category mechanism, e.g. "Gregors
  recommendations" for a friend's list
- Places already present as the *same place* (identical link or Google
  place ID) are skipped. Places that match an existing restaurant
  otherwise go through a **review** before anything is saved: one question
  each, "Same as …" (per candidate, with its list) or "Different"; all
  must be answered. "Same": the existing restaurant gets the imported link
  (if it had none), missing coordinates, the tags, the note (if it had
  none), and the visit if the place carried a rating. "Different": a new
  restaurant, remembered via `not_same_as`
- One confirmation and one write per import
- Exporting *to* a Google Maps list isn't possible: Google has no public
  API to create or fill a "List" (researched 2026-10; only unofficial
  scrapers exist, which would send data to a third party — Section 3.1)

### 9.12 CSV export

- Settings → Export (CSV) → **Download CSV**: everything loaded, built in the
  browser, nothing sent anywhere. One row per visit with the restaurant's
  fields; one row per wishlist restaurant with empty visit columns.
  Columns: restaurant, address, lat, lng, google_maps_url, tags (";"-
  separated), note, visited_at, rating, comment, created_by

### 9.13 Settings, History and restore

- Settings is a list of collapsible sections (native `<details>`, 2026-11),
  all closed except "Data repo & token" while that isn't filled in:
  **Data repo & token** · **Import from Google Maps** (9.11, hidden for
  now) · **Export
  (CSV)** (9.12) · **Archive** · **Colour scheme** (9.1) · **Tags** ·
  **History**; the app version
  below them
- **Shared data repo** (one field accepting `owner/repo`, a GitHub page
  link or a clone URL — `parseRepoInput`; unparseable input is rejected;
  stored as separate owner/repo values), optional **My private repo**
  (Phase 2, Section 10.1; `foodlog_private_owner`/`foodlog_private_repo`;
  an empty field removes it; must differ from the shared one) and
  **Personal access token**; both trimmed,
  stored only in this browser (`foodlog_owner`, `foodlog_repo`,
  `foodlog_token`), with a note saying so. **Remove token** clears it. A
  401 shows "token rejected — paste it again". A missing data *repo* is an
  error (so a typo never looks like an empty list); a missing *file* is a
  normal fresh start
- Under the token field a collapsible **"What is this and how do I get
  one?"** for friends: a token is like a password just for this app; a
  free GitHub account and an invitation to the organization are needed;
  nine short steps to create a fine-grained token, written with the
  user 2026-11-29 to match GitHub's form: open Generate new token; write
  a Token name; select the organization as Resource owner in the
  dropdown; set an expiration; set Only select repositories → Select
  repositories → tick both; + Add permissions → Contents; in its
  dropdown Read-only → Read and write; Generate token, keep it, wait for approval; paste it into the
  Personal access token field. It stays in this browser
- **My nickname** (shown to friends next to my ratings): saved in the
  shared file's `people` (Section 8); a nickname someone else already
  uses (ignoring case) is refused — checked inside the save against the
  shared file as just loaded from GitHub (`nicknameTaken`), so no reload
  is needed; friends see the new name on their next load or ↻
- With a private repo and old data still in the shared one: the one-time
  **Move to my private repo** box (Section 10.4)
- **Archive** checkbox (9.10) and **Tags** (9.9)
- **History** (`restoreView.js`): every save is a commit in the data repo.
  "Show recent saves" lists them (date, commit message; 30 per page,
  "Show older saves"; `GET …/commits?path=foodlog.json`). Each has
  **"Before this save…"**, which reads the file at the parent commit
  (`GET …/contents/foodlog.json?ref=<sha>`) and lists restaurants that
  existed then but are gone now (`missingRestaurants`); tick → **Bring
  back ticked** re-adds them with their visits from then
  (`restoreRestaurants`; anything that exists again is left alone; ones
  merged away since are labelled, as they'd come back without the moved
  visits). Nothing else changes. Last resort: **Restore everything to
  this state** (confirmation). Both are new saves, so they can be undone
  the same way. Not covered: bringing back a single deleted visit of a
  restaurant that still exists

### 9.14 Refresh and updates

- ↻ reloads the data from the repo (no automatic sync; a manual reload is
  enough). It — and app start — also fetches `js/app.js` from the app's
  own site (same origin, bypassing the cache) and compares its
  `APP_VERSION`; if the live one differs, a banner "A new version is
  available — Update now" appears. Update re-downloads every same-origin
  file the page loaded (from the Resource Timing API, so there's no file
  list to maintain) and reloads. Relies on the exact line
  `const APP_VERSION = "…";` in `app.js`
- Before setup (no repo/token) ↻ only checks for a new app version and
  says so ("up to date (version …) — nothing to load yet"), never an
  error

### 9.15 Saving and write conflicts

- Every write (`writeWithConflictRetry` in `app.js`): fetch the latest
  file and its `sha`, apply the change (a pure function, Section 8), PUT
  it with that `sha`. On a 409 conflict (someone else wrote in between),
  reload, re-apply and retry once
- Each write is one commit in the data repo with a short message written
  by the app (e.g. "Delete 3 restaurant(s)"); these messages may contain
  restaurant names, which is fine — the data repo is private

