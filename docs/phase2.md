# Foodlog – Phase 2 (friends)

Part of the Foodlog project docs — see `CLAUDE.md` for the working rules
and the section map (section numbers are the same across all files).

## 10. Phase 2 – friends (decided 2026-11, in progress)

Up to ~10 friends add their own ratings and see each other's — while each
person's **wishlist, tags and notes stay private**. Decided with the user
2026-11 (option "own accounts + organization"; the alternatives — one
shared token, or one token per friend from the owner's account — were
rejected: no real identity, credentials on many phones, against GitHub's
terms).

### 10.1 Accounts, repos and tokens

- A free **GitHub organization** owns the data. `foodlog-data` is moved
  into it ("Transfer repository" keeps the whole history). The app repo
  stays where it is (public, GitHub Pages).
- **Why:** fine-grained tokens can't reach a repo owned by someone else's
  *personal* account as a mere collaborator, but they can reach an
  organization's repos as a member — and they stay limited to the repos
  chosen, so Section 4.1's minimal permissions hold.
- Each person has their **own GitHub account** and is an org member with
  base permission "No permission", plus access to exactly two repos:
  - `foodlog-data` — shared by everyone (write)
  - `foodlog-private-<name>` — their **private repo**; only they have
    access. Caveat, accepted: organization owners can technically open
    every repo in the org, so friends trust the owner with their private
    data
- **One fine-grained token per person**: resource owner = the
  organization, "Only select repositories" = `foodlog-data` + their own
  private repo, permission Contents: read and write (a fine-grained token
  works for one owner only, which is why the private repo lives in the
  org too). The org may require the owner to approve each new token once
- **App settings**: Shared repo, Private repo, Token — all runtime
  settings, never hardcoded (Section 3.1). The private repo is optional:
  without it everything is shared and the Private switch is unavailable
  (a hint explains)
- **Identity**: `created_by` stays the GitHub login from `GET /user`, i.e.
  verified by GitHub — nobody can rate under someone else's name

### 10.2 Data model

- **Shared file** — `foodlog.json` in `foodlog-data`, format of Section 8,
  but restaurants carry only *facts about the place*: name, lat/lng,
  address, osm, google_maps_url, not_same_as, archived_at, created_by/at.
  No tags or notes there anymore. Visits on shared restaurants are shared
  (each with its `created_by`)
- **Private file** — `foodlog.json` in the person's private repo, same
  format, plus two fields:
  - `restaurants` / `visits`: private restaurants (with their tags and
    note inline) and their visits
  - `wishlist`: ids of *shared* restaurants on my wishlist
  - `personal`: `{ "<shared restaurant id>": { "tags": [...], "note":
    "..." } }` — my own tags and note on shared restaurants
- **On load** both files are read and merged into one set of views; each
  view knows its `visibility` ("shared" | "private"). References to
  shared restaurants that no longer exist are ignored
- **Per person**:
  - **Wishlist** = my private restaurants without visits + the shared
    restaurants in my `wishlist` (also when friends have rated them).
    Rating one myself takes it off my wishlist
  - **Rated** = restaurants with at least one visit I can see (mine and
    friends' shared ones)
  - **Person selector** on the list and the map: **Everyone** (default) ·
    **Me** · each person who has shared ratings (by GitHub login). Picking
    a person shows only the restaurants *that person* rated, with *their*
    latest rating instead of the average — "show me Anna's list" when
    trusting someone's taste. It can only show what that person shared;
    their private entries stay private
  - **Tags and notes** are always my own, and so are tag colours: with a
    private file, `tag_colors` is stored there (the shared file's are
    only a fallback until the migration)
  - **Rating shown** in list and map with "Everyone" = the average of each
    person's *latest* visit (so frequent visitors don't count more), e.g.
    ★★★★☆ with "4.3 · 3 people"; with one person selected, that person's
    latest rating. The restaurant page lists each person's latest rating
    and all visits with names
- Additive: an old single-user file still reads fine (tags/notes inline
  on shared restaurants are shown until the migration, 10.4)

### 10.3 Behaviour

- **Defaults**: a new rated restaurant is **shared**; a wishlist place
  ("Haven't been yet", or an import without rating) is **private**; import
  tags become personal tags
- **Private / Shared switch** on the restaurant page:
  - private → shared: first checked against the shared restaurants for
    duplicates (a friend may have added it already → offer "add my visits
    to theirs"); then the restaurant and my visits are written to the
    shared file and removed from the private one; my tags/note stay
    personal
  - shared → private: only when every visit on it is mine
  - two files = two commits: always write the destination first, then
    remove from the source, so a failure can duplicate but never lose data
- **"Add to my wishlist"** on any shared restaurant (puts its id into my
  `wishlist`); "Remove from my wishlist"
- **Guards** (enforced by the app only — GitHub gives everyone write
  access to the whole shared file, so these prevent mistakes, not bad
  intent; History can undo): visits can be edited/deleted only by whoever
  made them; anyone can correct a shared restaurant's facts (name,
  location, archived); a shared restaurant can be deleted only when nobody
  else has visits on it. Merging duplicates is allowed (it moves visits,
  it doesn't change them)
- Duplicate detection, Find locations, archive, History and CSV export
  work across both files; changes are written to whichever file holds the
  restaurant. History gets a Shared/Private choice; the CSV gains
  "visibility" and "by" columns

### 10.4 Migration of the current data (one-time, asks first)

Today's `foodlog.json` holds only the owner's data. Once the private repo
is set and the app finds something to move, Settings → Data repo & token
shows a box **"Move to my private repo"** (and the status line after
loading points to it): it names what's still in the shared repo — "your
wishlist (n places), your tags and notes on m rated restaurants and your
tag colours" — and moves it after a confirmation. Built 2026-11 as pure
functions in `files.js`:
- `migrationPlan(shared, me)`: wishlist = shared restaurants without
  visits created by me (or with no/"unknown" creator — never a friend's;
  those are only counted, "stay shared"); tagged = the others with inline
  tags/note; colours = the shared file's `tag_colors`
- save 1, private file (`migratePrivate`): the wishlist restaurants move
  in with the tags/note *shown* for them; every tagged shared restaurant
  without a personal entry gets one from its inline tags/note (an
  existing personal entry wins — it's what was shown); `tag_colors`
  united, the private file's winning
- save 2, shared file (`migrateShared`): removes only what the private
  file now holds — wishlist restaurants present there (and still without
  visits), inline tags/note where a personal entry exists, colours the
  private file has. So nothing can be lost; after an interruption the box
  stays and the move is simply run again (both steps are idempotent)
- the shared file is re-read right before; both are normal saves
  (undoable via History). The app looks exactly the same afterwards
  (checked by tests). Done before inviting anyone

### 10.5 Data file size

The app reads `foodlog.json` through the Contents API, which returns a
file's content only up to **1 MB**. A restaurant takes ~530 bytes, a
visit ~270 bytes (pretty-printed), so the limit is around 1,200
restaurants with as many visits — quickly reached with ~10 people.
**Fixed 2026-11** (`fileText` in `api.js`): when the Contents API returns
encoding `none` and no content (files over 1 MB), the file is read via
the Git Blobs API (`GET /repos/{owner}/{repo}/git/blobs/{sha}`, up to
100 MB, same token and permission) — for the current file and History
versions. Verified against a public 5 MB file: Contents gives encoding
`none`, Blobs the full 5,179,756 bytes. **Writing** large files: GitHub
documents no size limit for `PUT …/contents/…`; not verifiable before a
real file gets that big (today ~0.3 MB). If saving ever fails at that
size, the fallback is the Git Data API (create blob → tree → commit →
move the branch), a bigger change. Beyond that, every load and save transfers the whole file (a few MB
is still fine on a phone) and more people means more write conflicts
(handled by the retry, Section 9.15).

### 10.6 Milestones (commit after each, ask before each push)

1. [x] This plan, reviewed by the user (2026-11-01)
2. [x] Size fix (10.5)
3. [x] Two files: Settings fields, reading/writing/merging both, the
       Private/Shared switch, defaults for new entries and imports (works
       before the org exists — the private repo can be tested in the
       owner's own account first). Built 2026-11: `files.js` (pure:
       `mergeFiles`, `placeFacts`, `routePlan`, `applyPersonalChanges`),
       `data.js` helpers (`setPersonal`, `addPersonal`, `dropPersonal`,
       `addToWishlist`, `removeFromWishlist`, `mergePersonal`,
       `mergeKeepId`; tag rename/delete also reach `personal`), per-person
       `isRated`/`isWishlist` in `buildRestaurantViews(doc, { me })`. In
       `app.js` every save names its file (`writeFile(target, …)`, which
       skips writes that change nothing); `fileOf(id)` picks it. Merging
       works within one file only (a private and a shared restaurant must
       be made the same first). History has a Shared/Private choice. A
       shared restaurant without any visits counts as its creator's
       wishlist entry, so the owner's current data keeps working before
       the migration
4. [x] Migration of the owner's data (10.4) — organization set up by the
       user 2026-11 (Section 7); built 2026-11-24
5. [x] Multi-person display and guards (built 2026-11-24; decided with
       the user: nicknames in the shared file, an average shown as
       "4.3★ (3)", a picked person shows only their rated places, the
       Person dropdown next to City). `data.js`: `byPerson`, `average`,
       `ratedByMe` on each view, `personOf`, `withShownRating`,
       `peopleIn`, nicknames; guards in `app.js` (`ownVisit`,
       `deleteRestaurantsEverywhere` refuses restaurants friends rated,
       re-checked on the fresh file). Names and the dropdowns only appear
       once a second person has rated something, so the single-user app
       looks as before
6. [ ] Setup guide for friends (README, written 2026-11-29: "Joining
       Foodlog with friends", steps alternating friend/owner, no names
       — the owner sends org/repo names and the app link), first friend
       invited (trial run: the owner's development account as test
       friend); fold the final state into Sections 5, 8, 9 and retire
       this plan

