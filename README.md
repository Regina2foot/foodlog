# Foodlog

A small web app to rate restaurants (0–5 stars, comment) and keep a
wishlist of places to try, with a map (OpenStreetMap) and links to Google
Maps. Runs entirely in the browser — no server, no build step, no
framework.

## How it works

- This repo (public) contains only the app code, served for free via
  GitHub Pages.
- Ratings are stored as JSON in a **separate, private** data repo (plus one
  private repo per person for their wishlist, tags and notes), read and
  written at runtime through the GitHub Contents API.
- Each person uses their own GitHub Personal Access Token, stored only in
  their own browser's `localStorage`.
- The only other services the app talks to: **OpenStreetMap** for the map
  images, and **Nominatim** (OpenStreetMap's place search) for searches
  and "what's here?" lookups — only the search text or tapped position is
  sent, never ratings, comments, tags or your token. No analytics, no
  tracking. Your own location is only used when you tap ◎ or sort by
  distance, stays on your device and is never sent anywhere.

## Joining Foodlog with friends — setup guide

Foodlog's data lives in a GitHub **organization** run by one person (the
"owner"). Everyone has their own GitHub account and their own key (a
*token*). What each person shares and what stays private:

- **Shared with everyone in the group:** restaurants you rated and your
  visits (rating, comment, date), shown with your nickname.
- **Private, only for you:** your wishlist, your tags, your notes and your
  tag colours — they live in your own private repo.
- Honest caveat: the organization's owner can technically open every repo
  in the organization, including private ones. Friends trust the owner
  with that.

The repo names used below — `foodlog-data` for the shared repo and
`foodlog-private-<name>` for each person's private repo — are just the
examples this group uses; they could be called anything, because everyone
types the names into the app's Settings.

**Friends don't need this page:** the app link itself shows a welcome page
with their steps for as long as Foodlog isn't set up in their browser. Just
send them the link.

The steps alternate between the friend (**F**) and the owner (**O**).

### F1 — GitHub account

Create a free account on [github.com](https://github.com) (Sign up), if you
don't have one. Send the owner your **GitHub username**.

### O1 — Invite

Organization → **People** → **Invite member** → the friend's username →
role **Member**.

### F2 — Accept the invitation

GitHub sends an email ("… invited you to join …"); open it and **Join**.
(Or on github.com, via the notification bell.)

### O2 — Give access (after F2)

1. `foodlog-data` → **Settings** → **Collaborators and teams** → **Add
   people** → the friend → role **Write** (not Admin, which would let them
   change the repo's settings, add people or delete it). As organization
   owner you automatically have admin rights on every repo, whatever the
   list shows for you.
2. Organization → **Repositories** → **New repository**: owner = the
   organization, name `foodlog-private-<friend>`, **Private**, tick **Add a
   README file** → Create. Then in that repo: **Settings** →
   **Collaborators and teams** → **Add people** → the friend → **Write**.
3. Send the friend: the **app link**, the shared repo
   (`<organization>/foodlog-data`) and their private repo
   (`<organization>/foodlog-private-<friend>`).

### F3 — Create your token

The app shows these steps too: ⚙ Settings (top right) → Data repo &
token → "What is this and how do I get one?".

1. On github.com: your profile picture → **Settings** → **Developer
   settings** (at the bottom) → **Personal access tokens** →
   **Fine-grained tokens** → **Generate new token**.
2. Write anything into **Token name**, e.g. "Foodlog".
3. **Resource owner:** select the organization in the dropdown menu.
4. **Expiration:** set any date you like (when it expires, the app says
   the token was rejected and you simply make a new one).
5. **Repository access:** **set** it to "Only select repositories". Then
   click **Select repositories** and tick both: `foodlog-data` and your
   `foodlog-private-…` repo.
6. Click **+ Add permissions**, search for **Contents** and select it.
7. Contents now appears in the permissions list: in its dropdown, change
   **Read-only** to **Read and write**.
8. Click **Generate token**, copy it and keep it safe (GitHub shows it only
   once). Wait until the owner has approved it (O3).

### O3 — Approve the token

Organization → **Settings** → **Personal access tokens** → **Pending
requests** → check it's limited to the friend's two repos with Contents
read/write → **Approve**.

### F4 — Set up the app

1. Open the app link. (On a phone you can add it to the home screen:
   Android Chrome menu → "Add to Home screen"; iPhone Safari share button →
   "Add to Home Screen".)
2. **⚙ Settings** (top right) → **Data repo & token**:
   - **Shared data repo**: `<organization>/foodlog-data`
   - **My private repo**: `<organization>/foodlog-private-<you>`
   - **Personal access token**: paste it
   - **Save settings** — the list loads.
3. **My nickname**: the name your friends see next to your ratings →
   **Save nickname**.

Your token is stored only in this browser and only ever sent to
`api.github.com`. **Remove token** in Settings clears it (e.g. on a shared
computer). Never send your token to anyone, not even the owner.

### Removing someone

Organization → **People** → remove them. Their token stops working at
once; the ratings they shared stay. Their private repo can be deleted.

## Using the app

- **List**: one row per restaurant with its latest rating, in **Rated**
  and **Wishlist** (places you haven't been to yet). When several people
  rated a place, the average of each person's latest rating is shown
  ("4.3★ (3)"); the **Person** dropdown shows just one person's ratings. Sort (also by
  distance from you), filter by tag or city, search by name, or show
  possible duplicates (grouped: same address, similar name, …). Tick rows to delete or
  merge them, or to add/remove tags on all of them at once (**Tags…**).
- Tap a row for the **restaurant page**: everyone's visits (you can only
  change your own), a rating-over-time chart, location, Google Maps
  buttons, **Add to my wishlist** for places friends rated, and **Edit
  restaurant** (name, tags, note, archive, delete — not when friends
  rated it). **🔒 Private / 👥 Shared** switches whether friends see it.
- **Map**: your restaurants as dots in their tag colours (solid = rated,
  ring = wishlist); filter by stars and tags; ◎ shows where you are; a
  restaurant's popup has **Navigate** (directions in Google Maps). Search
  a place or paste an address (e.g. from Google Maps), or tap the map, to
  add one.
  **Find locations…** looks up restaurants that have no location yet
  (e.g. after an import) by name in an area you name, like "Berlin" — it
  only places them automatically when the match is unambiguous.
- **New**: name, location ("Set location on map"), tags, note, then a
  rating (the meaning of each star is shown) or "haven't been yet". If it
  looks like a restaurant you already have, the app offers to add the
  visit there instead.
- **⚙ Settings** (top right; collapsible sections): data repos, token
  and nickname;
  **Export** (CSV, one row per visit); **Colour scheme** (Foodlog, light
  or dark);
  **Archive** (show closed restaurants as a third list); **Tags** (rename
  or delete a tag everywhere); **History** (every save is a version —
  bring back deleted restaurants, or restore a whole older state).
- **↻** reloads the data and checks for a new app version.

## Local development

No build step needed. From the project folder:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a browser.

## Project structure

Plain HTML/CSS/JavaScript, split into ES modules under `js/`:

- `api.js` – GitHub API access (read/write, history)
- `data.js` – the data document (restaurants + visits) and all changes to it
- `render.js` – list rendering, stars, tag pickers and chips
- `sort.js` – list sorting and the map filter
- `csv.js` – CSV export
- `maps.js` – Google Maps link handling and validation
- `history.js` – the restaurant page (visits, rating chart, edit forms)
- `settings.js` – local (localStorage) runtime settings
- `files.js` – the shared and the private file: merging, routing, the one-time move
- `googleImport.js` – Google Takeout CSV import (hidden in the app for now)
- `duplicates.js` – duplicate detection (same Google place / similar name)
- `tagColors.js` – one distinct colour per tag (stored once assigned)
- `theme.js` – applies the chosen colour scheme (Foodlog, light, dark)
- `tagTools.js` – renaming/deleting tags and the bulk tag panel
- `mapView.js` – the Map tab (Leaflet + OpenStreetMap tiles)
- `geo.js` – place search / lookup of a tapped spot (Nominatim)
- `location.js` – your own position (only when you ask for it)
- `locate.js`, `locateView.js` – "Find locations" for restaurants without one
- `restoreView.js` – Settings → History (bring back deleted restaurants)
- `app.js` – wires the modules together, event handling, entry point

See `CLAUDE.md` for the principles this app is built to follow (privacy,
security, extensibility) and `docs/` for the data model and a detailed
description of every feature.
