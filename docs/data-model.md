# Foodlog – Data model

Part of the Foodlog project docs — see `CLAUDE.md` for the working rules
and the section map (section numbers are the same across all files).

## 8. Data model

**Why restaurants + visits (redesign v2, 2026-10).** The first version
stored one object per visit in `ratings.json` and identified a restaurant
by its Google Maps link. That caused most of the complexity (grouping by
exact link, a `restaurant_id` override for merges, place-ID tricks, short
links that can't be compared) and gave no coordinates for a map —
Google's exports carry none either. So restaurants and visits are
separate, restaurants have a location, and the Google link is only an
optional extra. There was **no migration**: v2 started with an empty
`foodlog.json` and the data came back by re-importing the Google lists.
The old `ratings.json` may still sit in the data repo; the app never
reads, changes or deletes it.

File `foodlog.json` in the data repo (created by the app on the first
save):

```json
{
  "version": 2,
  "restaurants": [
    {
      "id": "1a2b3c4d",
      "name": "Trattoria Milano",
      "lat": 52.5123, "lng": 13.4567,
      "address": "Musterstraße 1, Berlin",
      "google_maps_url": "https://maps.app.goo.gl/xyz123",
      "osm": "node/123456789",
      "tags": ["Italian", "Date night"],
      "note": "Recommended by a friend",
      "not_same_as": ["9z8y7x6w"],
      "archived_at": null,
      "created_by": "github-username",
      "created_at": "2026-09-20T18:32:00Z"
    }
  ],
  "visits": [
    {
      "id": "a1b2c3d4",
      "restaurant_id": "1a2b3c4d",
      "rating": 4,
      "comment": "Great pasta, loud on weekends",
      "visited_at": "2026-09-20",
      "created_by": "github-username",
      "created_at": "2026-09-20T18:32:00Z"
    }
  ],
  "tag_colors": { "Italian": "#e6194b", "Date night": "#3cb44b" }
}
```

**Restaurant** — only `id` and `name` are required:
- `id`: 8 hex characters (`generateId`, from `crypto.randomUUID`); never
  changes, not even on merge
- `lat`/`lng`: numbers, absent/null until the place is located
- `address`: free text — Nominatim's formatted address when the location
  came from a search or map tap
- `osm`: OpenStreetMap reference like `node/123`, only set when the
  location came from a *venue* (restaurant/café/bar/shop…), never from a
  building or address point (Section 9.6)
- `google_maps_url`: only from the Google import (there's no form field
  for it), stored exactly as it came; must pass the http(s) check before
  being opened (Section 4.1)
- `tags`: free-form, several per restaurant; describe the restaurant
  (cuisine, occasion, the list it came from such as "Gregors
  recommendations"). Tags double as categories — there's deliberately no
  separate category field
- `note`: free text about the restaurant itself (e.g. who recommended it),
  as opposed to a visit's comment
- `not_same_as`: restaurant ids the user said are different places (Not
  the same / Save separately / Different in the import review); such pairs
  are never suggested as duplicates again
- `archived_at`: `YYYY-MM-DD` when archived as closed (Section 9.10);
  null/absent = not archived
- `created_by`: the GitHub login of the token's account (`GET /user`)

**Visit**:
- `restaurant_id`: the restaurant it belongs to
- `rating`: whole number 0–5, required — one overall rating, meanings in
  Section 13. A 0 is a real rating ("no recommendation"), not "unrated"
- `comment`, `visited_at` (`YYYY-MM-DD`), `created_by`, `created_at`

**Nicknames** (`people`, shared file only, added 2026-11): GitHub login →
nickname (max 30 characters), each person sets only their own in
Settings; without one the login is shown (Section 10.2).

**Tag colours** (`tag_colors`, added 2026-11): tag → `#rrggbb`; only
valid hex colours are used. Filled in automatically by the app on every
save (Section 9.9); entries of tags no longer in use may stay.

**Derived, never stored**: a restaurant with no visits is on the
**Wishlist**; with at least one it's **Rated**, and its latest visit
(newest `visited_at`, then `created_at`) is what the list and map show
(`buildRestaurantViews` in `data.js`, which also adds `isWishlist`,
`isArchived`, `latest`, `visits` newest first).

**Rules**:
- Every change is a pure function in `data.js` returning a new document
  (so a write conflict can re-apply it to fresh data, Section 9.15)
- Robust to missing/unknown fields (Section 6): `normalizeDoc` tolerates
  odd files; unknown fields are kept untouched. Leftovers from earlier
  versions — `price_level` on visits, a few `not_on_osm_at` on
  restaurants — are simply ignored
- Schema changes are additive only, and now that the app is in real use
  (since 2026-10-25) they need a question first (Section 2.1)
- **Merge** (`mergeRestaurants`): the restaurant with the most visits
  (then the oldest) is kept; the others' visits move onto it; tags are
  united, notes joined, location/address/osm/link filled in where the kept
  one has none; `not_same_as` references to the removed ones are pointed
  at the kept one; then the others are deleted
- **Delete** removes a restaurant together with all its visits

