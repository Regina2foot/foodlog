import {
  emptyDoc,
  buildRestaurantViews,
  updateRestaurant,
  deleteRestaurants,
  addVisit,
  updateVisit,
  deleteVisit,
  mergeRestaurants,
  markRestaurantsDifferent,
  renameTag,
  deleteTag,
  changeTags,
  restoreRestaurants,
  mergeKeepId,
  setPersonal,
  addPersonal,
  dropPersonal,
  addToWishlist,
  removeFromWishlist,
  mergePersonal,
  generateId,
  hasLocation,
  withShownRating,
  peopleIn,
  personOf,
  nicknamesOf,
  setNickname,
  nicknameTaken,
  cleanNickname,
  DATA_FILE,
} from "./data.js";
import { sortRestaurants, matchesMapFilter, STAR_VALUES } from "./sort.js";
import { renderRestaurantList, renderListHeader, renderStarPicker, renderTagPicker, renderTagFilter, setStatus, renderTagChipsMulti } from "./render.js";
import { computeTagColors, withTagColors, setTagColor } from "./tagColors.js";
import {
  getSettings,
  saveSettings,
  removeToken,
  hasCompleteSettings,
  parseRepoInput,
  getLocateArea,
  saveLocateArea,
  getShowArchived,
  saveShowArchived,
  getTheme,
  saveTheme,
  savePrivateRepo,
  hasPrivateRepo,
} from "./settings.js";
import { mergeFiles, placeFacts, routePlan, applyPersonalChanges, migrationPlan, migratePrivate, migrateShared } from "./files.js";
import { fetchDataDoc, saveDataDoc, fetchCurrentUser, fetchDataHistory, fetchDataDocAt, GitHubApiError } from "./api.js";
import { renderRestaurantDetail } from "./history.js";
import { openMapsUrl, googleDirectionsUrl } from "./maps.js";
import { restaurantsToCsv, downloadCsv } from "./csv.js";
import { decodeImportFile, parseGoogleMapsExport, buildImport, applyImport } from "./googleImport.js";
import { extractPlaceKey, normalizeName, createMatcher, findDuplicateSections, distanceMeters } from "./duplicates.js";
import { lastPosition, requestPosition } from "./location.js";
import { renderMap, onMapTap, visibleArea, focusRestaurant, showSearchResults, showCandidate, clearPicking, onLocate, showUserPosition } from "./mapView.js";
import { searchWithFallbacks, lookupPosition } from "./geo.js";
import { renderTagManager, renderBulkTagEditor } from "./tagTools.js";
import { createLocatePanel } from "./locateView.js";
import { createRestorePanel } from "./restoreView.js";

// Settings → "Import from Google Maps" (Section 9.11): hidden since
// 2026-11 — it was for the owner's one-time move and is too complicated
// for friends. The code stays; set this to true to bring it back.
const SHOW_GOOGLE_IMPORT = false;

// Bump on every change that gets pushed, so a device still running a
// cached older app.js is easy to spot (shown at the bottom of Settings).
const APP_VERSION = "2026-11-29l";

// Phones have no visible error console; surface anything uncaught in the
// status line instead of failing silently.
function showUnexpectedError(err) {
  const el = document.getElementById("status-message");
  if (el) setStatus(el, `Unexpected error: ${(err && err.message) || err}`, true);
}
window.addEventListener("error", (e) => showUnexpectedError(e.error || e.message));
window.addEventListener("unhandledrejection", (e) => showUnexpectedError(e.reason));

// The data (CLAUDE.md Sections 8, 10): the shared file and — with a private
// repo set — my private file, each { doc, sha } as last read or written.
const files = { shared: { doc: emptyDoc(), sha: null }, private: null };
// Both merged for display (files.js mergeFiles); rebuilt after every change.
let doc = emptyDoc();
let views = []; // restaurant views (data.js), rebuilt in refreshList()

function refreshMerged() {
  doc = mergeFiles(files.shared.doc, files.private ? files.private.doc : null);
}

function twoFiles() {
  return Boolean(files.private);
}

// Which file holds a restaurant: "private" only if it's in my private file
// (and not also shared, after an interrupted move).
function fileOf(id) {
  const inPrivate = files.private && files.private.doc.restaurants.some((r) => r.id === id);
  return inPrivate && !files.shared.doc.restaurants.some((r) => r.id === id) ? "private" : "shared";
}

// The file that stores my tag colours: my private file once there is one
// (tags are personal, Section 10.2), else the shared one.
function colorFile() {
  return twoFiles() ? "private" : "shared";
}

// What the merged document would be with `fileDoc` as `target`'s content.
function mergedWith(target, fileDoc) {
  return target === "shared"
    ? mergeFiles(fileDoc, files.private ? files.private.doc : null)
    : mergeFiles(files.shared.doc, fileDoc);
}

function currentViews() {
  return buildRestaurantViews(doc, { me: currentUser });
}

function repoFor(target) {
  const { owner, repo, token, privateOwner, privateRepo } = getSettings();
  return target === "private" ? { owner: privateOwner, repo: privateRepo, token } : { owner, repo, token };
}

// Each list view keeps its own sorting; the options differ because a
// wishlist place has no visit (so no rating or visit date), only the date
// it was added.
// "Distance" (nearest first) needs the user's position, asked for when
// it's chosen (location.js).
const SORT_OPTIONS = {
  visited: [
    ["rating", "Rating"],
    ["name", "Name"],
    ["date", "Date"],
    ["distance", "Distance"],
  ],
  wishlist: [
    ["name", "Name"],
    ["added", "Date added"],
    ["distance", "Distance"],
  ],
  archived: [
    ["name", "Name"],
    ["rating", "Rating"],
    ["date", "Date"],
    ["distance", "Distance"],
  ],
};
const sortState = {
  visited: { field: "rating", dir: "desc" },
  wishlist: { field: "name", dir: "asc" },
  archived: { field: "name", dir: "asc" },
};
let currentUser = null;
let listView = "visited"; // "visited" (Rated) | "wishlist" | "archived"
let tagFilter = ""; // "" = all tags
// City filter for the list: "" = all; NO_CITY = restaurants without a known city.
const NO_CITY = "\u0000none";
let cityFilter = "";
// Person filter for the list and the map (Section 10.2): "" = everyone,
// else one person (data.js personOf) — only what they rated, their rating.
let personFilter = "";
let tagColors = new Map(); // tag -> colour, recomputed whenever the list is rendered
let formTags = []; // New form's current tag selection
let renamingTag = null; // tag whose rename input is open in Settings
let colouringTag = null; // tag whose colour swatches are open in Settings
let showDuplicates = false;
let nameSearch = ""; // normalized, "" = no search
const selectedIds = new Set();

// Detail view: which restaurant, and which form (if any) is open.
let detailId = null;
const closedDetailUi = () => ({ editingRestaurant: false, addingVisit: false, editingVisitId: null, sharingMatches: null });
let detailUi = closedDetailUi();

// Map tab "choose a location" mode (CLAUDE.md Section 9.6):
// null = just browsing; { type: "restaurant", id, name } = for an existing
// restaurant; { type: "form" } = for the New form.
let mapPick = null;
// Location chosen on the map for the New form: { lat, lng, address, osm }.
let formLocation = null;
// Map tab filter (sort.js matchesMapFilter); kept while the app is open.
let mapFilter = { ratings: new Set(), tags: new Set() };
// "Find locations" panel on the Map tab (created in initLocatePanel).
let locatePanel = null;
// Restaurant to centre on the next time the map is drawn ("Show on map").
let pendingFocusId = null;

// Applies `mutate` (doc -> doc) to one file ("shared" | "private") and
// writes the result, re-fetching the latest document/sha first and retrying
// once on a 409 write conflict (see CLAUDE.md Section 9.15). A change that
// changes nothing isn't written (no empty commit) — so multi-file actions
// can simply call this for every file that might be affected.
async function writeFile(target, mutate, { message, maxAttempts = 2 } = {}) {
  if (target === "private" && !files.private) throw new Error("No private repo is set in Settings");
  const config = repoFor(target);
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const { doc: latest, sha: latestSha } = await fetchDataDoc(config);
    // Tag colours (Section 9.9) are stored in one file: every tag gets its
    // colour stored before the change (so a new tag can't shift colours
    // that weren't stored yet) and after it (for the tags it added).
    const keepsColors = target === colorFile();
    const base = keepsColors ? withTagColors(latest, mergedWith(target, latest)) : latest;
    const changed = mutate(base);
    const next = keepsColors ? withTagColors(changed, mergedWith(target, changed)) : changed;
    if (JSON.stringify(changed) === JSON.stringify(base) || JSON.stringify(next) === JSON.stringify(latest)) {
      files[target] = { doc: latest, sha: latestSha };
      refreshMerged();
      return latest;
    }
    try {
      const result = await saveDataDoc({ ...config, doc: next, sha: latestSha, message });
      files[target] = { doc: next, sha: result.sha };
      refreshMerged();
      return next;
    } catch (err) {
      if (err instanceof GitHubApiError && err.status === 409) {
        lastError = err;
        continue; // reload the latest data and reapply the change
      }
      throw err;
    }
  }
  throw lastError;
}

// True while the last load failed because the setup doesn't work (wrong
// or expired token, no access, repo not found) — then the welcome page
// shows instead of the list. Network trouble (status 0) doesn't count.
let setupProblem = false;
const SETUP_ERRORS = [401, 403, 404];

async function loadData() {
  setStatus(els.statusMessage, "Loading…");
  try {
    const [sharedResult, privateResult] = await Promise.all([
      fetchDataDoc(repoFor("shared")),
      hasPrivateRepo()
        ? fetchDataDoc(repoFor("private")).catch((err) => {
            throw new GitHubApiError(`Private repo: ${err.message}`, err.status);
          })
        : null,
    ]);
    files.shared = { doc: sharedResult.doc, sha: sharedResult.sha };
    files.private = privateResult ? { doc: privateResult.doc, sha: privateResult.sha } : null;
    setupProblem = false;
    refreshWelcome();
    refreshMerged();
    syncHistoryFileChoice();
    refreshList();
    if (detailId) refreshDetail();
    const privateCount = files.private ? files.private.doc.restaurants.length : 0;
    setStatus(
      els.statusMessage,
      sharedResult.isNew && !privateCount
        ? `No data yet — your first save creates ${DATA_FILE} in your data repo.`
        : `Loaded ${doc.restaurants.length} restaurant(s), ${doc.visits.length} visit(s)` +
            (files.private ? ` (${privateCount} private).` : ".") +
            (pendingMigration() ? " Your wishlist, tags and notes are still in the shared repo — see Settings → Data repo & token." : "")
    );
  } catch (err) {
    if (err instanceof GitHubApiError && SETUP_ERRORS.includes(err.status)) {
      setupProblem = true;
      refreshWelcome();
    }
    setStatus(els.statusMessage, describeError(err, "Failed to load"), true);
  }
}

async function resolveCurrentUser() {
  const { token } = getSettings();
  if (!token) {
    currentUser = null;
    return;
  }
  try {
    currentUser = await fetchCurrentUser(token);
  } catch {
    currentUser = null;
  }
}

function describeError(err, prefix) {
  if (err instanceof GitHubApiError && err.status === 401) {
    return `${prefix}: GitHub rejected the token — it may be mistyped, expired or revoked. Paste it again in Settings.`;
  }
  return `${prefix}: ${err.message || "unknown error"}`;
}

const els = {
  statusMessage: document.getElementById("status-message"),
  restaurantListBody: document.getElementById("restaurant-list-body"),
  sortFieldSelect: document.getElementById("sort-field"),
  updateLocationButton: document.getElementById("btn-update-location"),
  cityFilter: document.getElementById("city-filter"),
  cityFilterLabel: document.getElementById("city-filter-label"),
  personFilter: document.getElementById("person-filter"),
  personFilterLabel: document.getElementById("person-filter-label"),
  mapPersonFilter: document.getElementById("map-person-filter"),
  mapPersonLabel: document.getElementById("map-person-label"),
  nicknameForm: document.getElementById("nickname-form"),
  nicknameInput: document.getElementById("setting-nickname"),
  sortDirButton: document.getElementById("btn-sort-dir"),
  refreshButton: document.getElementById("btn-refresh"),
  exportButton: document.getElementById("btn-export-csv"),
  settingsForm: document.getElementById("settings-form"),
  settingsStatus: document.getElementById("settings-status"),
  dataRepoInput: document.getElementById("setting-data-repo"),
  privateRepoInput: document.getElementById("setting-private-repo"),
  tokenInput: document.getElementById("setting-token"),
  removeTokenButton: document.getElementById("btn-remove-token"),
  migrateBox: document.getElementById("migrate-box"),
  migrateText: document.getElementById("migrate-text"),
  migrateButton: document.getElementById("btn-migrate"),
  ratingForm: document.getElementById("rating-form"),
  locationHint: document.getElementById("field-location-hint"),
  nameInput: document.getElementById("field-name"),
  noteInput: document.getElementById("field-note"),
  ratingPicker: document.getElementById("field-rating"),
  commentInput: document.getElementById("field-comment"),
  tagsPicker: document.getElementById("field-tags"),
  visitedAtInput: document.getElementById("field-visited-at"),
  listPanel: document.getElementById("list-panel"),
  detailPanel: document.getElementById("detail-panel"),
  detailContent: document.getElementById("detail-content"),
  backToListButton: document.getElementById("btn-back-to-list"),
  wishlistCheckbox: document.getElementById("field-wishlist"),
  visitedFieldsContainer: document.getElementById("visited-fields"),
  viewVisitedButton: document.getElementById("btn-view-visited"),
  viewWishlistButton: document.getElementById("btn-view-wishlist"),
  viewArchivedButton: document.getElementById("btn-view-archived"),
  showArchivedCheckbox: document.getElementById("setting-show-archived"),
  sortControls: document.getElementById("sort-controls"),
  restaurantTableHeaderRow: document.getElementById("restaurant-table-header-row"),
  importFileInput: document.getElementById("import-file-input"),
  importTagInput: document.getElementById("import-tag-input"),
  importStatus: document.getElementById("import-status"),
  deleteSelectedButton: document.getElementById("btn-delete-selected"),
  mergeSelectedButton: document.getElementById("btn-merge-selected"),
  tagFilterContainer: document.getElementById("tag-filter"),
  updateBanner: document.getElementById("update-banner"),
  updateButton: document.getElementById("btn-update-app"),
  viewToggle: document.getElementById("view-toggle"),
  showDuplicatesCheckbox: document.getElementById("show-duplicates"),
  nameSearchInput: document.getElementById("name-search"),
  duplicateWarning: document.getElementById("duplicate-warning"),
  notSameButton: document.getElementById("btn-not-same"),
  tagsSelectedButton: document.getElementById("btn-tags-selected"),
  bulkTagsPanel: document.getElementById("bulk-tags-panel"),
  tagManager: document.getElementById("tag-manager"),
  historyPanel: document.getElementById("history-panel"),
  historyFile: document.getElementById("history-file"),
  historyFileLabel: document.getElementById("history-file-label"),
  importReview: document.getElementById("import-review"),
  mapContainer: document.getElementById("map"),
  mapSummary: document.getElementById("map-summary"),
  mapPanel: document.querySelector('[data-tab-panel="map"]'),
  mapPickBanner: document.getElementById("map-pick-banner"),
  locatePanel: document.getElementById("locate-panel"),
  mapRatingFilter: document.getElementById("map-rating-filter"),
  mapTagFilter: document.getElementById("map-tag-filter"),
  mapPickText: document.getElementById("map-pick-text"),
  mapPickCancel: document.getElementById("btn-map-pick-cancel"),
  mapSearchForm: document.getElementById("map-search-form"),
  mapSearchInput: document.getElementById("map-search-input"),
  mapResults: document.getElementById("map-results"),
  formPickLocation: document.getElementById("btn-form-pick-location"),
  formClearLocation: document.getElementById("btn-form-clear-location"),
};

function matchesNameSearch(restaurant) {
  return !nameSearch || normalizeName(restaurant.name).includes(nameSearch);
}

function refreshList() {
  refreshPersonFilters();
  views = withShownRating(currentViews(), personFilter);
  tagColors = computeTagColors(doc);
  // Distances only exist once the user has shared their position.
  const position = lastPosition();
  if (position) {
    for (const r of views) if (hasLocation(r)) r.distanceKm = distanceMeters(position, r) / 1000;
  }
  let sorted;
  let mode;
  const groupStarts = new Set();
  const headings = new Map();
  let showDistance = false;

  if (showDuplicates) {
    // One section per category (duplicates.js), each a run of groups.
    sorted = [];
    for (const section of findDuplicateSections(views)) {
      const groups = section.groups.filter((g) => g.some(matchesNameSearch));
      if (groups.length === 0) continue;
      headings.set(sorted.length, `${section.title} — ${section.hint}`);
      for (const group of groups) {
        groupStarts.add(sorted.length);
        sorted.push(...group);
      }
    }
    mode = "duplicates";
  } else {
    // Rated = has at least one visit; Wishlist = no visits (Section 8).
    // Archived restaurants only show in their own view (if enabled).
    // With a person picked, Rated and Archived show only what they rated.
    const inView = views.filter((r) =>
      listView === "archived"
        ? r.isArchived && (!personFilter || r.isRated)
        : !r.isArchived && (listView === "wishlist" ? r.isWishlist : r.isRated)
    );
    refreshTagFilter(inView);
    refreshCityFilter(inView);
    const filtered = inView.filter(
      (r) => matchesNameSearch(r) && (!tagFilter || r.tags.includes(tagFilter)) && matchesCityFilter(r)
    );
    const { field, dir } = sortState[listView];
    sorted = sortRestaurants(filtered, field, dir);
    showDistance = field === "distance";
    // The archived view uses the Rated columns (rating, date, comment).
    mode = listView === "archived" ? "visited" : listView;
  }

  els.viewToggle.hidden = showDuplicates;
  if (showDuplicates) {
    els.tagFilterContainer.hidden = true;
    els.cityFilterLabel.hidden = true;
  }
  // The wishlist is always mine, so no person choice there.
  if (showDuplicates || listView === "wishlist") els.personFilterLabel.hidden = true;

  const allSelected = sorted.length > 0 && sorted.every((r) => selectedIds.has(r.id));
  renderListHeader(els.restaurantTableHeaderRow, mode, (checked) => {
    for (const r of sorted) {
      if (checked) selectedIds.add(r.id);
      else selectedIds.delete(r.id);
    }
    refreshList();
  }, allSelected, { showDistance });

  renderRestaurantList(
    els.restaurantListBody,
    sorted,
    (id) => showDetail(id),
    mode,
    (id, checked) => {
      if (checked) selectedIds.add(id);
      else selectedIds.delete(id);
      updateBulkActionButtons();
    },
    selectedIds,
    {
      groupStarts,
      headings,
      showDistance,
      tagColors,
      emptyMessage:
        nameSearch || tagFilter
          ? "No restaurants match your search or tag filter."
          : personFilter && listView !== "wishlist"
            ? `${nameOf(personFilter)} hasn't rated anything here yet.`
          : listView === "archived" && !showDuplicates
            ? "No archived restaurants."
            : undefined,
    }
  );
  els.sortControls.hidden = showDuplicates;
  syncSortControls();
  updateBulkActionButtons();
  refreshTagPicker();
  refreshTagManager();
  refreshMigrateBox();
  refreshNicknameForm();
  refreshMap();
}

// Draws the Map tab, but only while it's visible (Leaflet needs its size).
function refreshMap() {
  if (els.mapPanel.hidden) return;
  // Archived (closed) restaurants never appear on the map.
  // Only what's in my lists: rated by anyone, or on my wishlist — or, with
  // a person picked, only what they rated.
  const active = views.filter((r) => !r.isArchived && (r.isRated || (!personFilter && r.isWishlist)));
  // "Show on map" for a restaurant the filter hides: clear the filter.
  const focus = pendingFocusId && active.find((r) => r.id === pendingFocusId);
  if (focus && !matchesMapFilter(focus, mapFilter)) mapFilter = { ratings: new Set(), tags: new Set() };
  renderMapFilters(active);

  const matching = active.filter((r) => matchesMapFilter(r, mapFilter));
  const shown = renderMap(els.mapContainer, matching, {
    tagColors,
    onOpenRestaurant: (id) => {
      renderTab("list");
      showDetail(id);
    },
    onNavigateRestaurant: (restaurant) => {
      try {
        openMapsUrl(googleDirectionsUrl(restaurant));
      } catch (err) {
        setStatus(els.statusMessage, err.message, true);
      }
    },
  });
  // Keep the blue dot once the user has asked for their position.
  const position = lastPosition();
  if (position) showUserPosition(position);
  const total = active.length;
  const filtered = mapFilter.ratings.size > 0 || mapFilter.tags.size > 0;
  els.mapSummary.textContent =
    total === 0
      ? "No restaurants yet."
      : filtered
        ? `${matching.length} of ${total} restaurants match the filter` +
          (shown === matching.length ? "." : `; ${shown} of them have a location and are shown.`)
        : shown === total
          ? `All ${total} restaurants are on the map.`
          : `${shown} of ${total} restaurants have a location and are shown here. The others don't have one yet.`;
  els.mapPickBanner.hidden = !mapPick;
  els.mapPickText.textContent = !mapPick
    ? ""
    : mapPick.type === "restaurant"
      ? `Choose the location of "${mapPick.name}": search below or tap the map.`
      : "Choose the location for your new restaurant: search below or tap the map.";
  locatePanel?.refresh();
  if (pendingFocusId) {
    focusRestaurant(pendingFocusId);
    pendingFocusId = null;
  }
}

// Rating chips + tag chips above the map; only tags that occur in
// non-archived restaurants are offered. Rating chips combine freely: each
// star value and Wishlist toggle on/off; "All" = no rating filter.
function renderMapFilters(active) {
  const ratings = mapFilter.ratings;
  const setRatings = (next) => {
    mapFilter = { ...mapFilter, ratings: next };
    refreshMap();
  };
  const chip = (label, isActive, onClick) => {
    const button = el("button", { type: "button", className: "filter-chip" + (isActive ? " active" : ""), textContent: label });
    button.setAttribute("aria-pressed", String(isActive));
    button.addEventListener("click", onClick);
    return button;
  };
  const toggle = (value) => () => {
    const next = new Set(ratings);
    if (next.has(value)) next.delete(value);
    else next.add(value);
    setRatings(next);
  };
  els.mapRatingFilter.textContent = "";
  els.mapRatingFilter.append(
    chip("All", ratings.size === 0, () => setRatings(new Set())),
    ...[...STAR_VALUES].reverse().map((v) => chip(`${v}★`, ratings.has(v), toggle(v))),
    chip("Wishlist", ratings.has("wishlist"), toggle("wishlist"))
  );
  const tags = [...new Set(active.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b));
  // Drop selected tags that no longer exist (renamed/deleted).
  const kept = new Set([...mapFilter.tags].filter((t) => tags.includes(t)));
  if (kept.size !== mapFilter.tags.size) mapFilter = { ...mapFilter, tags: kept };
  els.mapTagFilter.hidden = tags.length === 0;
  const scroll = els.mapTagFilter.scrollLeft; // keep the chip row where it was
  renderTagChipsMulti(els.mapTagFilter, tags, tagColors, mapFilter.tags, (next) => {
    mapFilter = { ...mapFilter, tags: next };
    refreshMap();
  });
  els.mapTagFilter.scrollLeft = scroll;
}

// --- Choosing a location on the map ---------------------------------------

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  for (const child of children) node.appendChild(child);
  return node;
}

// Popup content for a searched or tapped place, with the action that fits
// the current mode. Text is set via textContent only.
function fillCandidateContent(box, place) {
  box.textContent = "";
  box.className = "map-popup";
  box.appendChild(el("strong", { textContent: place.name || "Unnamed spot" }));
  if (place.address) box.appendChild(el("span", { className: "hint", textContent: place.address }));
  const action = el("button", { type: "button" });
  if (mapPick?.type === "restaurant") {
    action.textContent = `Use as location of "${mapPick.name}"`;
    const { id, stayOnMap } = mapPick;
    action.addEventListener("click", () => applyLocationToRestaurant(id, place, stayOnMap));
  } else {
    action.textContent = mapPick?.type === "form" ? "Use this location" : "Add as new restaurant";
    action.addEventListener("click", () => applyLocationToForm(place));
  }
  box.appendChild(action);
}

function choosePlace(place) {
  const box = el("div");
  fillCandidateContent(box, place);
  showCandidate(place.lat, place.lng, box);
}

async function handleMapTap(lat, lng) {
  const box = el("div", { className: "map-popup" }, [el("span", { className: "hint", textContent: "Looking up this spot…" })]);
  const handle = showCandidate(lat, lng, box);
  let place = null;
  try {
    place = await lookupPosition(lat, lng);
  } catch (err) {
    setStatus(els.statusMessage, describeError(err, "Lookup failed"), true);
  }
  fillCandidateContent(box, place || { lat, lng, name: "", address: "", osm: null });
  handle.update();
}

function renderMapResults(places) {
  els.mapResults.textContent = "";
  els.mapResults.hidden = places.length === 0;
  for (const place of places) {
    const button = el("button", { type: "button", className: "map-result" }, [
      el("strong", { textContent: place.name || "(no name)" }),
      el("span", { className: "hint", textContent: place.address }),
    ]);
    button.addEventListener("click", () => choosePlace(place));
    els.mapResults.appendChild(el("li", {}, [button]));
  }
}

async function runMapSearch() {
  const query = els.mapSearchInput.value.trim();
  if (!query) return;
  els.mapSearchInput.blur();
  setStatus(els.statusMessage, "Searching…");
  try {
    // Also takes pasted addresses: simpler versions are tried if the full
    // text isn't found (geo.js searchVariants).
    const { places, vague } = await searchWithFallbacks(query, visibleArea());
    renderMapResults(places);
    showSearchResults(places, choosePlace);
    setStatus(
      els.statusMessage,
      vague
        ? "Only the street or area was found, not the exact address. Pick it and check the position, or tap the right spot on the map."
        : places.length
          ? `${places.length} result(s). Pick one in the list or on the map.`
          : "Nothing found. Try adding the city to the search, move the map there first, or tap the spot on the map."
    );
  } catch (err) {
    setStatus(els.statusMessage, describeError(err, "Search failed"), true);
  }
}

function endMapPick() {
  mapPick = null;
  clearPicking();
  els.mapResults.hidden = true;
  els.mapResults.textContent = "";
}

function locationFields(place) {
  return { lat: place.lat, lng: place.lng, address: place.address || "", osm: place.osm || null };
}

// stayOnMap: picked from the "Find locations" list, so go back there
// instead of to the restaurant's page.
async function applyLocationToRestaurant(id, place, stayOnMap = false) {
  try {
    await writeFile(fileOf(id), (d) => updateRestaurant(d, id, locationFields(place)), { message: "Set restaurant location" });
    endMapPick();
    refreshList();
    if (!stayOnMap) {
      renderTab("list");
      showDetail(id);
    }
    setStatus(els.statusMessage, "Location saved.");
  } catch (err) {
    setStatus(els.statusMessage, describeError(err, "Failed to save location"), true);
  }
}

function applyLocationToForm(place) {
  formLocation = locationFields(place);
  if (!els.nameInput.value.trim() && place.name) els.nameInput.value = place.name;
  updateFormLocationHint();
  endMapPick();
  showTab("new");
}

function updateFormLocationHint() {
  els.locationHint.textContent = formLocation
    ? `📍 ${formLocation.address || "Location chosen on the map"}`
    : "No location yet.";
  els.formClearLocation.hidden = !formLocation;
}

function initMapPicking() {
  onMapTap(handleMapTap);
  onLocate(() => useMyLocation({ centerMap: true }));
  els.mapSearchForm.addEventListener("submit", (e) => {
    e.preventDefault();
    runMapSearch();
  });
  els.mapPickCancel.addEventListener("click", () => {
    const pick = mapPick;
    endMapPick();
    if (pick?.stayOnMap) {
      refreshMap();
    } else if (pick?.type === "restaurant") {
      renderTab("list");
      showDetail(pick.id);
    } else {
      showTab("new");
    }
  });
  els.formPickLocation.addEventListener("click", () => {
    mapPick = { type: "form" };
    els.mapSearchInput.value = els.nameInput.value.trim();
    showTab("map");
  });
  els.formClearLocation.addEventListener("click", () => {
    formLocation = null;
    updateFormLocationHint();
  });
}

// Saves locations found by "Find locations" in one commit per file; skips
// any restaurant that got a location meanwhile (or was deleted).
async function saveFoundLocations(updates) {
  for (const target of ["shared", "private"]) {
    const mine = updates.filter((u) => fileOf(u.id) === target);
    if (mine.length === 0) continue;
    await writeFile(
      target,
      (d) =>
        mine.reduce(
          (acc, { id, place }) =>
            acc.restaurants.some((r) => r.id === id && !hasLocation(r)) ? updateRestaurant(acc, id, locationFields(place)) : acc,
          d
        ),
      { message: `Set location of ${mine.length} restaurant(s)` }
    );
  }
  refreshList();
}

function initLocatePanel() {
  locatePanel = createLocatePanel(els.locatePanel, {
    getRestaurants: () => views.filter((r) => !r.isArchived && (r.isRated || r.isWishlist)),
    getLastArea: getLocateArea,
    saveArea: saveLocateArea,
    isPicking: () => Boolean(mapPick),
    saveLocations: saveFoundLocations,
    // Pick mode for one restaurant from the review list, with its candidates
    // shown as grey markers; tapping anywhere else on the map works too.
    chooseOnMap: (restaurant, candidates) => {
      mapPick = { type: "restaurant", id: restaurant.id, name: restaurant.name, stayOnMap: true };
      els.mapSearchInput.value = restaurant.name;
      refreshMap();
      renderMapResults(candidates);
      showSearchResults(candidates, choosePlace);
      els.mapContainer.scrollIntoView({ behavior: "smooth", block: "center" });
    },
    openRestaurant: (id) => {
      renderTab("list");
      showDetail(id);
    },
    setStatus: (text, isError = false) => setStatus(els.statusMessage, text, isError),
    describeError,
  });
}

// Settings → History: bring back deleted restaurants from an older version,
// or restore a whole older version. Both are ordinary new saves. With a
// private repo, a choice says which file's history is shown.
let historyTarget = "shared";

function initRestorePanel() {
  els.historyFile.addEventListener("change", () => {
    historyTarget = els.historyFile.value;
    buildRestorePanel();
  });
  buildRestorePanel();
}

// Shows the file choice only with a private repo (called after loading).
function syncHistoryFileChoice() {
  els.historyFileLabel.hidden = !twoFiles();
  if (!twoFiles() && historyTarget !== "shared") {
    historyTarget = "shared";
    els.historyFile.value = "shared";
    buildRestorePanel();
  }
}

function buildRestorePanel() {
  const target = historyTarget;
  const restore = async (mutate, message, doneText) => {
    setStatus(els.statusMessage, "Saving…");
    try {
      await writeFile(target, mutate, { message });
      refreshList();
      setStatus(els.statusMessage, doneText);
    } catch (err) {
      setStatus(els.statusMessage, describeError(err, "Failed to restore"), true);
    }
  };
  els.historyPanel.textContent = "";
  createRestorePanel(els.historyPanel, {
    fetchHistory: (page) => fetchDataHistory(repoFor(target), page),
    fetchVersion: (ref) => fetchDataDocAt(repoFor(target), ref),
    getDoc: () => (files[target] || files.shared).doc,
    restoreSelected: (older, ids) =>
      restore(
        (d) => restoreRestaurants(d, older, ids),
        `Bring back ${ids.length} restaurant(s) from an older version`,
        `Brought back ${ids.length} restaurant(s).`
      ),
    restoreAll: (older, label) => restore(() => older, `Restore the version ${label}`, "Restored that version."),
    describeError,
  });
}

function allKnownTags() {
  return [...new Set(doc.restaurants.flatMap((r) => r.tags || []))].sort((a, b) => a.localeCompare(b));
}

// Re-renders the New form's tag picker, preserving the current in-progress
// selection (formTags) while refreshing which tags are available.
function refreshTagPicker() {
  renderTagPicker(
    els.tagsPicker,
    allKnownTags(),
    formTags,
    (next) => {
      formTags = next;
      refreshTagPicker();
    },
    tagColors
  );
}

// Tag chips for the current view (Rated or Wishlist): only tags that occur
// there. A selected tag that no longer occurs resets the filter to "all".
function refreshTagFilter(restaurantsInView) {
  const tags = [...new Set(restaurantsInView.flatMap((r) => r.tags))].sort((a, b) => a.localeCompare(b));
  if (tagFilter && !tags.includes(tagFilter)) tagFilter = "";
  els.tagFilterContainer.hidden = tags.length === 0;
  renderTagFilter(els.tagFilterContainer, tags, tagColors, tagFilter, (tag) => {
    tagFilter = tag;
    selectedIds.clear();
    refreshList();
  });
}

// City dropdown (cities from the stored addresses, data.js cityOf). Only
// shown when the current view has more than one city (or some unknown).
// --- Several people (Section 10.2) ---------------------------------------

function myPersonKey() {
  return personOf(null, currentUser);
}

// A person's name as shown: their nickname, else their GitHub login; mine
// with "(me)" after it ("Anna (me)", or just "Me" while my login is unknown).
function nameOf(login) {
  if (isMine(login) || login === myPersonKey()) {
    if (!currentUser) return "Me";
    return `${nicknamesOf(doc).get(currentUser) || currentUser} (me)`;
  }
  return nicknamesOf(doc).get(login) || login;
}

// Everyone with ratings; names and the person choice only appear once a
// second person has rated something.
function currentPeople() {
  return peopleIn(currentViews(), currentUser);
}

function refreshPersonFilters() {
  const people = currentPeople();
  if (personFilter && !people.includes(personFilter)) personFilter = "";
  const show = people.length > 1;
  els.personFilterLabel.hidden = !show;
  els.mapPersonLabel.hidden = !show;
  for (const select of [els.personFilter, els.mapPersonFilter]) {
    select.textContent = "";
    select.appendChild(el("option", { value: "", textContent: "Everyone" }));
    for (const person of people) select.appendChild(el("option", { value: person, textContent: nameOf(person) }));
    select.value = personFilter;
  }
}

function setPersonFilter(value) {
  personFilter = value;
  selectedIds.clear();
  refreshList();
}

function refreshNicknameForm() {
  els.nicknameForm.hidden = !currentUser;
  if (currentUser && document.activeElement !== els.nicknameInput) {
    els.nicknameInput.value = nicknamesOf(files.shared.doc).get(currentUser) || "";
  }
}

// Checked against the shared file as it is on GitHub right now (writeFile
// loads it fresh), so a name a friend took meanwhile is caught too. The
// new nickname is saved there at once; friends see it on their next load.
async function saveNickname() {
  const name = cleanNickname(els.nicknameInput.value);
  setStatus(els.settingsStatus, "Saving…");
  let taken = false;
  try {
    await writeFile(
      "shared",
      (d) => {
        taken = nicknameTaken(d, currentUser, name);
        return taken ? d : setNickname(d, currentUser, name);
      },
      { message: "Set my nickname" }
    );
    refreshList();
    if (taken) {
      setStatus(els.settingsStatus, `Someone else is already called "${name}" — please choose another nickname.`, true);
      return;
    }
    refreshNicknameForm();
    setStatus(els.settingsStatus, name ? `Saved — friends see you as "${name}".` : "Nickname removed — friends see your GitHub login.");
  } catch (err) {
    setStatus(els.settingsStatus, describeError(err, "Failed to save"), true);
  }
}

function matchesCityFilter(r) {
  if (!cityFilter) return true;
  return cityFilter === NO_CITY ? !r.city : r.city === cityFilter;
}

function refreshCityFilter(restaurantsInView) {
  const counts = new Map();
  let unknown = 0;
  for (const r of restaurantsInView) {
    if (r.city) counts.set(r.city, (counts.get(r.city) || 0) + 1);
    else unknown++;
  }
  const options = [...counts.keys()].sort((a, b) => a.localeCompare(b));
  if (cityFilter && cityFilter !== NO_CITY && !counts.has(cityFilter)) cityFilter = "";
  if (cityFilter === NO_CITY && unknown === 0) cityFilter = "";
  els.cityFilterLabel.hidden = options.length + (unknown ? 1 : 0) < 2;
  els.cityFilter.textContent = "";
  els.cityFilter.appendChild(el("option", { value: "", textContent: `All cities (${restaurantsInView.length})` }));
  for (const city of options) els.cityFilter.appendChild(el("option", { value: city, textContent: `${city} (${counts.get(city)})` }));
  if (unknown) els.cityFilter.appendChild(el("option", { value: NO_CITY, textContent: `No city known (${unknown})` }));
  els.cityFilter.value = cityFilter;
}

// Asks for the user's position (only ever after a tap) and redraws the
// list and map with it. Returns the position or null.
async function useMyLocation({ centerMap = false } = {}) {
  setStatus(els.statusMessage, "Getting your location…");
  try {
    const position = await requestPosition();
    setStatus(els.statusMessage, `Location updated (accurate to about ${Math.round(position.accuracy)} m).`);
    refreshList();
    showUserPosition(position, { center: centerMap });
    return position;
  } catch (err) {
    setStatus(els.statusMessage, err.message, true);
    return null;
  }
}

function updateBulkActionButtons() {
  const count = selectedIds.size;
  // The Tags panel reflects the selection it was opened with.
  closeBulkTags();
  els.tagsSelectedButton.hidden = count === 0;
  els.tagsSelectedButton.textContent = `Tags… (${count})`;
  els.deleteSelectedButton.hidden = count === 0;
  els.deleteSelectedButton.textContent = `Delete selected (${count})`;
  els.mergeSelectedButton.hidden = count < 2;
  els.mergeSelectedButton.textContent = `Merge selected (${count})`;
  els.notSameButton.hidden = !showDuplicates || count < 2;
  els.notSameButton.textContent = `Not the same (${count})`;
}

// Runs a detail-view change (`run` does the writes), then closes any open
// form and re-renders.
async function saveDetailChange(run, doneText) {
  setStatus(els.statusMessage, "Saving…");
  try {
    await run();
    detailUi = closedDetailUi();
    refreshList();
    refreshDetail();
    setStatus(els.statusMessage, doneText);
  } catch (err) {
    setStatus(els.statusMessage, describeError(err, "Failed to save"), true);
  }
}

const isMine = (createdBy) => !currentUser || !createdBy || createdBy === "unknown" || createdBy === currentUser;

// Deletes restaurants (and their visits) from whichever file holds them,
// and forgets my tags/notes/wishlist entries for the shared ones.
// Restaurants friends rated are never deleted — their ratings would go too
// (Section 10.3; checked again on the freshly loaded file).
async function deleteRestaurantsEverywhere(ids) {
  const ratedByOthers = (visits, id) => visits.some((v) => v.restaurant_id === id && !isMine(v.created_by));
  const blocked = ids.filter((id) => ratedByOthers(doc.visits, id));
  if (blocked.length) {
    throw new Error(
      ids.length === 1
        ? "Friends have rated it, so it can't be deleted — archive it instead (Edit restaurant → Archive)"
        : `${blocked.length} of the selected restaurants have been rated by friends, so nothing was deleted — untick those, or archive them instead`
    );
  }
  const sharedIds = ids.filter((id) => fileOf(id) === "shared");
  const privateIds = ids.filter((id) => fileOf(id) === "private");
  if (sharedIds.length) {
    await writeFile("shared", (d) => deleteRestaurants(d, sharedIds.filter((id) => !ratedByOthers(d.visits, id))), {
      message: `Delete ${sharedIds.length} restaurant(s)`,
    });
  }
  if (twoFiles()) {
    await writeFile("private", (d) => dropPersonal(deleteRestaurants(d, privateIds), sharedIds), {
      message: `Delete ${ids.length} restaurant(s)`,
    });
  }
}

// Private → shared (Section 10.3), optionally into an existing shared
// restaurant (`intoId`: my visits go there). Destination first, then the
// private file, so an interruption can duplicate but never lose anything.
// My tags/note stay mine (as personal entries); a place without visits
// stays on my wishlist.
async function makeShared(id, { intoId = null, differentFrom = [] } = {}) {
  const priv = files.private.doc;
  const restaurant = priv.restaurants.find((r) => r.id === id);
  if (!restaurant) return;
  const visits = priv.visits.filter((v) => v.restaurant_id === id);
  const targetId = intoId || id;
  const facts = placeFacts(restaurant);
  if (differentFrom.length) facts.not_same_as = [...new Set([...(facts.not_same_as || []), ...differentFrom])];
  await writeFile(
    "shared",
    (d) => {
      const known = new Set(d.visits.map((v) => v.id));
      const moved = visits.filter((v) => !known.has(v.id)).map((v) => ({ ...v, restaurant_id: targetId }));
      const restaurants = intoId || d.restaurants.some((r) => r.id === id) ? d.restaurants : [...d.restaurants, facts];
      return { ...d, restaurants, visits: [...d.visits, ...moved] };
    },
    { message: intoId ? "Share visits to an existing restaurant" : "Share a restaurant" }
  );
  await writeFile(
    "private",
    (d) => {
      let next = deleteRestaurants(d, [id]);
      next = addPersonal(next, targetId, { tags: restaurant.tags || [], note: restaurant.note || "" });
      return visits.length ? next : addToWishlist(next, targetId);
    },
    { message: "Share a restaurant" }
  );
}

// Shared → private: only while every visit on it is mine. My tags/note go
// back onto it. Destination (private) first, then the shared file.
async function makePrivate(id) {
  const shared = files.shared.doc;
  const restaurant = shared.restaurants.find((r) => r.id === id);
  if (!restaurant) return;
  const visits = shared.visits.filter((v) => v.restaurant_id === id);
  if (!visits.every((v) => isMine(v.created_by))) throw new Error("Friends have rated it, so it stays shared");
  const view = currentViews().find((r) => r.id === id);
  await writeFile(
    "private",
    (d) => {
      if (d.restaurants.some((r) => r.id === id)) return dropPersonal(d, [id]);
      const known = new Set(d.visits.map((v) => v.id));
      const moved = { ...placeFacts(restaurant), tags: view?.tags || [], note: view?.note || "" };
      return dropPersonal({ ...d, restaurants: [...d.restaurants, moved], visits: [...d.visits, ...visits.filter((v) => !known.has(v.id))] }, [id]);
    },
    { message: "Make a restaurant private" }
  );
  await writeFile("shared", (d) => deleteRestaurants(d, [id]), { message: "Make a restaurant private" });
}

// --- One-time move of my old data into the private file (Section 10.4) ---

// The move still to do, or null (no private repo, unknown user, or nothing
// left to move).
function pendingMigration() {
  if (!twoFiles() || !currentUser) return null;
  const plan = migrationPlan(files.shared.doc, currentUser);
  return plan.needed ? plan : null;
}

function describeMigration(plan) {
  const parts = [];
  if (plan.wishlist.length) parts.push(`your wishlist (${plan.wishlist.length} place(s))`);
  if (plan.tagged.length) parts.push(`your tags and notes on ${plan.tagged.length} rated restaurant(s)`);
  if (plan.colors) parts.push("your tag colours");
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
}

function refreshMigrateBox() {
  const plan = pendingMigration();
  els.migrateBox.hidden = !plan;
  if (!plan) return;
  els.migrateText.textContent =
    `The shared repo still holds ${describeMigration(plan)}. Move them to your private repo before inviting ` +
    "friends — afterwards they only see your rated restaurants and your visits. Nothing you see in the app changes." +
    (plan.foreign ? ` (${plan.foreign} place(s) without visits were added by another GitHub account; they stay shared.)` : "");
}

// Two saves: the private file first, then the shared file loses only what
// the private file now holds (files.js migratePrivate/migrateShared), so
// an interruption can never lose anything — the button just stays.
async function runMigration() {
  const plan = pendingMigration();
  if (!plan) return;
  if (
    !confirm(
      `Move ${describeMigration(plan)} from the shared repo to your private repo?\n\n` +
        "Friends will then only see your rated restaurants and your visits. Nothing you see in the app changes. " +
        "It's two saves (private repo first); both can be undone in Settings → History."
    )
  ) {
    return;
  }
  els.migrateButton.disabled = true;
  try {
    setStatus(els.statusMessage, "Moving to your private repo… (1 of 2)");
    const fresh = await fetchDataDoc(repoFor("shared"));
    files.shared = { doc: fresh.doc, sha: fresh.sha };
    refreshMerged();
    await writeFile("private", (d) => migratePrivate(d, files.shared.doc, currentUser), {
      message: "Move my wishlist, tags and notes here",
    });
    setStatus(els.statusMessage, "Moving to your private repo… (2 of 2)");
    await writeFile("shared", (d) => migrateShared(d, files.private.doc, currentUser), {
      message: "Move my wishlist, tags and notes to my private repo",
    });
    refreshList();
    setStatus(
      els.statusMessage,
      pendingMigration()
        ? "Partly moved — something changed meanwhile. Tap “Move to my private repo” again for the rest."
        : "Done: your wishlist, tags, notes and tag colours are now in your private repo."
    );
  } catch (err) {
    refreshList();
    setStatus(els.statusMessage, describeError(err, "Moving stopped (nothing was lost — try again)"), true);
  } finally {
    els.migrateButton.disabled = false;
  }
}

// Saves name/tags/note from "Edit restaurant": on a shared restaurant (with
// a private repo) the name goes to the shared file, tags and note into my
// personal entry; otherwise all into the restaurant's file.
async function saveRestaurantEdit(id, { name, tags, note }) {
  const target = fileOf(id);
  if (target === "shared" && twoFiles()) {
    await writeFile("shared", (d) => updateRestaurant(d, id, { name }), { message: "Edit restaurant" });
    await writeFile("private", (d) => setPersonal(d, id, { tags, note }), { message: "Edit my tags and note" });
  } else {
    await writeFile(target, (d) => updateRestaurant(d, id, { name, tags, note }), { message: "Edit restaurant" });
  }
}

function refreshDetail() {
  const restaurant = currentViews().find((r) => r.id === detailId);
  if (!restaurant) {
    goToList();
    return;
  }
  const id = restaurant.id;
  // Only my own visits can be changed (Section 10.3).
  const ownVisit = (visitId) => {
    if (!isMine(restaurant.visits.find((v) => v.id === visitId)?.created_by)) {
      throw new Error("Only whoever made a visit can change or delete it");
    }
  };
  const ratedByFriends = restaurant.visits.some((v) => !isMine(v.created_by));
  const open = (changes) => {
    detailUi = { ...closedDetailUi(), ...changes };
    refreshDetail();
  };
  renderRestaurantDetail(
    els.detailContent,
    restaurant,
    {
      onOpenMaps: (url) => {
        try {
          openMapsUrl(url);
        } catch (err) {
          setStatus(els.statusMessage, err.message, true);
        }
      },
      onCancel: () => open({}),
      onEditRestaurant: () => open({ editingRestaurant: true }),
      onShowOnMap: () => {
        pendingFocusId = id;
        showTab("map");
      },
      onSetLocation: () => {
        mapPick = { type: "restaurant", id, name: restaurant.name };
        els.mapSearchInput.value = restaurant.name;
        if (hasLocation(restaurant)) pendingFocusId = id;
        showTab("map");
      },
      onSaveRestaurant: (changes) => saveDetailChange(() => saveRestaurantEdit(id, changes), "Restaurant updated."),
      onArchive: (archived) =>
        saveDetailChange(
          () =>
            writeFile(fileOf(id), (d) => updateRestaurant(d, id, { archived_at: archived ? new Date().toISOString().slice(0, 10) : null }), {
              message: archived ? "Archive restaurant" : "Unarchive restaurant",
            }),
          archived ? "Archived. It's now only in the Archived list (if enabled in Settings)." : "Back in your lists."
        ),
      onDeleteRestaurant: async () => {
        try {
          await deleteRestaurantsEverywhere([id]);
          refreshList();
          goToList();
          setStatus(els.statusMessage, "Restaurant deleted.");
        } catch (err) {
          setStatus(els.statusMessage, describeError(err, "Failed to delete"), true);
        }
      },
      onAddVisit: () => open({ addingVisit: true }),
      onSaveNewVisit: (fields) =>
        saveDetailChange(async () => {
          const target = fileOf(id);
          await writeFile(target, (d) => addVisit(d, { id: generateId(), restaurant_id: id, ...fields, ...stamp() }), {
            message: "Add visit",
          });
          // Rating it myself takes it off my wishlist (Section 10.2).
          if (target === "shared" && twoFiles()) {
            await writeFile("private", (d) => removeFromWishlist(d, [id]), { message: "Update my wishlist" });
          }
        }, "Visit added."),
      onEditVisit: (visitId) => open({ editingVisitId: visitId }),
      onSaveVisit: (visitId, fields) =>
        saveDetailChange(async () => {
          ownVisit(visitId);
          await writeFile(fileOf(id), (d) => updateVisit(d, visitId, fields), { message: "Edit visit" });
        }, "Visit updated."),
      onDeleteVisit: (visitId) =>
        saveDetailChange(async () => {
          ownVisit(visitId);
          await writeFile(fileOf(id), (d) => deleteVisit(d, visitId), { message: "Delete visit" });
        }, "Visit deleted."),
      // Several people (Section 10): names, guards, my wishlist.
      people: { show: currentPeople().length > 1, nameOf, isMine },
      deleteBlocked: ratedByFriends
        ? "Friends have rated it, so it can't be deleted (their ratings would be lost). Archive it instead, or delete your own visits."
        : null,
      wishlist:
        twoFiles() && restaurant.visibility === "shared" && !restaurant.ratedByMe && (restaurant.onMyWishlist || !restaurant.isWishlist)
          ? {
              on: Boolean(restaurant.onMyWishlist),
              onToggle: () =>
                saveDetailChange(
                  () =>
                    writeFile("private", (d) => (restaurant.onMyWishlist ? removeFromWishlist(d, [id]) : addToWishlist(d, id)), {
                      message: "Update my wishlist",
                    }),
                  restaurant.onMyWishlist ? "Removed from your wishlist." : "Added to your wishlist."
                ),
            }
          : null,
      // Private / Shared (Section 10.3), only with a private repo.
      visibility: twoFiles()
        ? {
            canMakePrivate: restaurant.visits.every((v) => isMine(v.created_by)),
            whyNot: "Friends have rated it, so it stays shared.",
          }
        : null,
      onMakeShared: () => {
        const sharedViews = currentViews().filter((r) => r.visibility === "shared" && r.id !== id);
        const matches = createMatcher(sharedViews)(restaurant).map((m) => m.restaurant);
        if (matches.length) {
          open({ sharingMatches: matches.slice(0, MAX_SHOWN_MATCHES) });
          return;
        }
        saveDetailChange(() => makeShared(id), "Shared with your friends.");
      },
      onShareInto: (intoId, differentFrom) =>
        saveDetailChange(async () => {
          await makeShared(id, { intoId, differentFrom });
          if (intoId) detailId = intoId;
        }, intoId ? "Your visits are now on the shared restaurant." : "Shared with your friends."),
      onMakePrivate: () => saveDetailChange(() => makePrivate(id), "Now private — only you can see it."),
    },
    detailUi,
    allKnownTags(),
    tagColors
  );
}

function stamp() {
  return { created_by: currentUser || "unknown", created_at: new Date().toISOString() };
}

// Phone back button: the list is the "home" history entry. Opening a
// restaurant or another tab adds exactly one entry on top (further
// navigation replaces it), so back always returns to the list, and back
// from the list leaves the app as usual. In-app "go to list" actions use
// history.back() too, so the history never gets out of step.
function isOnSubView() {
  return Boolean(history.state && history.state.foodlogSubView);
}

function enterSubView() {
  if (isOnSubView()) history.replaceState({ foodlogSubView: true }, "");
  else history.pushState({ foodlogSubView: true }, "");
}

function goToList() {
  if (isOnSubView()) history.back(); // popstate renders the list
  else renderTab("list");
}

// The detail view lives inside the List tab, replacing the list itself.
function showDetail(id) {
  detailId = id;
  detailUi = closedDetailUi();
  els.listPanel.hidden = true;
  els.detailPanel.hidden = false;
  refreshDetail();
  enterSubView();
  window.scrollTo(0, 0);
}

function showList() {
  detailId = null;
  detailUi = closedDetailUi();
  els.detailPanel.hidden = true;
  // Before setup, the welcome page stands in for the list.
  els.listPanel.hidden = welcomeNeeded();
}

function initDetailView() {
  els.backToListButton.addEventListener("click", goToList);
}

// Tabs are separate screens: only one panel is visible at a time. Showing
// "list" always returns to the list itself, even from an open detail view.
function renderTab(name) {
  for (const tab of document.querySelectorAll(".tab-bar .tab")) {
    const active = tab.dataset.tab === name;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  }
  // Settings has no tab, only the ⚙ button in the header.
  document.getElementById("btn-settings").classList.toggle("active", name === "settings");
  for (const panel of document.querySelectorAll("[data-tab-panel]")) {
    panel.hidden = panel.dataset.tabPanel !== name;
  }
  if (name === "list") showList();
  // Leaving the map ends any "choose a location" mode.
  if (name !== "map" && mapPick) endMapPick();
  window.scrollTo(0, 0);
  if (name === "map") refreshMap();
}

function showTab(name) {
  if (name === "list") {
    goToList();
    return;
  }
  renderTab(name);
  enterSubView();
}

function initTabs() {
  // A reload while on a sub view would otherwise leave a stale marker.
  if (isOnSubView()) history.replaceState(null, "");
  window.addEventListener("popstate", () => renderTab("list"));
  for (const tab of document.querySelectorAll(".tab-bar .tab")) {
    tab.addEventListener("click", () => showTab(tab.dataset.tab));
  }
  document.getElementById("btn-settings").addEventListener("click", () => showTab("settings"));
}

function setListView(view) {
  listView = view;
  selectedIds.clear();
  for (const [button, name] of [
    [els.viewVisitedButton, "visited"],
    [els.viewWishlistButton, "wishlist"],
    [els.viewArchivedButton, "archived"],
  ]) {
    button.classList.toggle("active", view === name);
    button.setAttribute("aria-pressed", String(view === name));
  }
  refreshList();
}

// Settings → Colour scheme: applied at once (js/theme.js), per device.
function initThemeChoice() {
  const radios = [...document.querySelectorAll('input[name="theme"]')];
  const current = getTheme();
  for (const radio of radios) {
    radio.checked = radio.value === current;
    radio.addEventListener("change", () => {
      if (!radio.checked) return;
      saveTheme(radio.value);
      window.foodlogApplyTheme?.(radio.value);
    });
  }
}

function initViewToggle() {
  els.viewVisitedButton.addEventListener("click", () => setListView("visited"));
  els.viewWishlistButton.addEventListener("click", () => setListView("wishlist"));
  els.viewArchivedButton.addEventListener("click", () => setListView("archived"));
  // The Archived view only exists while the setting is on.
  const applyShowArchived = () => {
    const show = getShowArchived();
    els.showArchivedCheckbox.checked = show;
    els.viewArchivedButton.hidden = !show;
    if (!show && listView === "archived") setListView("visited");
  };
  els.showArchivedCheckbox.addEventListener("change", () => {
    saveShowArchived(els.showArchivedCheckbox.checked);
    applyShowArchived();
  });
  applyShowArchived();
}

// Selection is cleared whenever the visible set changes, so bulk actions
// never touch rows that are currently hidden by search or the duplicates view.
function initListFilters() {
  els.showDuplicatesCheckbox.addEventListener("change", () => {
    showDuplicates = els.showDuplicatesCheckbox.checked;
    selectedIds.clear();
    refreshList();
  });
  els.nameSearchInput.addEventListener("input", () => {
    nameSearch = normalizeName(els.nameSearchInput.value);
    selectedIds.clear();
    refreshList();
  });
  // The list already filters while typing; Enter/Search just closes the
  // on-screen keyboard, which otherwise hides the results on a phone.
  els.nameSearchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      els.nameSearchInput.blur();
    }
  });
}

// Shared by the three bulk actions: confirm, write (once per file
// involved), clear selection.
function initBulkAction(button, { minCount, confirmText, run, doneText }) {
  button.addEventListener("click", async () => {
    const ids = [...selectedIds];
    if (ids.length < minCount) return;
    if (!confirm(confirmText(ids.length))) return;
    setStatus(els.statusMessage, "Saving…");
    try {
      await run(ids);
      selectedIds.clear();
      refreshList();
      setStatus(els.statusMessage, doneText(ids.length));
    } catch (err) {
      setStatus(els.statusMessage, describeError(err, "Failed to save"), true);
    }
  });
}

// Merging happens within one file; a private and a shared restaurant have
// to be made the same first (otherwise merging would silently share a
// private one). With shared ones, my personal tags/notes move along.
async function mergeSelected(ids) {
  const targets = new Set(ids.map(fileOf));
  if (targets.size > 1) {
    throw new Error("Some of them are private and some shared — make them all the same first (on each restaurant's page)");
  }
  const target = [...targets][0];
  const keepId = mergeKeepId(files[target].doc, ids);
  await writeFile(target, (d) => mergeRestaurants(d, ids), { message: `Merge ${ids.length} restaurants` });
  if (target === "shared" && twoFiles()) {
    await writeFile("private", (d) => mergePersonal(d, keepId, ids.filter((x) => x !== keepId)), { message: "Merge my tags and notes" });
  }
}

function initBulkActions() {
  initBulkAction(els.deleteSelectedButton, {
    minCount: 1,
    confirmText: (n) => `Delete ${n} restaurant(s) and all their visits? This cannot be undone.`,
    run: deleteRestaurantsEverywhere,
    doneText: (n) => `Deleted ${n} restaurant(s).`,
  });
  initBulkAction(els.mergeSelectedButton, {
    minCount: 2,
    confirmText: (n) => `Merge ${n} selected restaurants into one? Their visits, tags and notes are combined. This cannot be undone.`,
    run: mergeSelected,
    doneText: (n) => `Merged ${n} restaurants into one.`,
  });
  initBulkAction(els.notSameButton, {
    minCount: 2,
    confirmText: (n) => `Mark the ${n} selected restaurants as different from each other? They won't be suggested as duplicates of each other again.`,
    // Each file records it on its own restaurants (writeFile skips a file
    // without any of them).
    run: async (ids) => {
      for (const target of twoFiles() ? ["shared", "private"] : ["shared"]) {
        await writeFile(target, (d) => markRestaurantsDifferent(d, ids), { message: `Mark ${ids.length} restaurants as not duplicates` });
      }
    },
    doneText: (n) => `Marked ${n} restaurants as different.`,
  });
}

// Bulk tag changes: private restaurants carry their tags; on shared ones
// (with a private repo) my tags are personal entries in the private file;
// without one, tags stay on the shared restaurants.
async function changeTagsEverywhere(ids, { add, remove }) {
  const message = `Change tags on ${ids.length} restaurant(s)`;
  const sharedIds = ids.filter((id) => fileOf(id) === "shared");
  const privateIds = ids.filter((id) => fileOf(id) === "private");
  if (!twoFiles()) {
    await writeFile("shared", (d) => changeTags(d, ids, { add, remove }), { message });
    return;
  }
  const removeSet = new Set(remove);
  const current = new Map(currentViews().map((r) => [r.id, r.tags]));
  await writeFile(
    "private",
    (d) =>
      sharedIds.reduce(
        (acc, id) => setPersonal(acc, id, { tags: [...new Set([...(current.get(id) || []).filter((t) => !removeSet.has(t)), ...add])] }),
        changeTags(d, privateIds, { add, remove })
      ),
    { message }
  );
}

function closeBulkTags() {
  els.bulkTagsPanel.hidden = true;
  els.bulkTagsPanel.textContent = "";
}

function initBulkTags() {
  els.tagsSelectedButton.addEventListener("click", () => {
    if (!els.bulkTagsPanel.hidden) {
      closeBulkTags();
      return;
    }
    const ids = [...selectedIds];
    const selected = views.filter((r) => selectedIds.has(r.id));
    renderBulkTagEditor(els.bulkTagsPanel, allKnownTags(), selected, tagColors, {
      onCancel: closeBulkTags,
      onApply: async ({ add, remove }) => {
        if (add.length === 0 && remove.length === 0) {
          closeBulkTags();
          return;
        }
        setStatus(els.statusMessage, "Saving…");
        try {
          await changeTagsEverywhere(ids, { add, remove });
          selectedIds.clear();
          refreshList();
          setStatus(els.statusMessage, `Tags updated on ${ids.length} restaurant(s).`);
        } catch (err) {
          setStatus(els.statusMessage, describeError(err, "Failed to save"), true);
        }
      },
    });
    els.bulkTagsPanel.hidden = false;
  });
}

// Settings → Tags: rename or delete a tag on every restaurant.
function refreshTagManager() {
  const counts = new Map();
  for (const r of doc.restaurants) for (const tag of r.tags || []) counts.set(tag, (counts.get(tag) || 0) + 1);
  if (renamingTag && !counts.has(renamingTag)) renamingTag = null;
  if (colouringTag && !counts.has(colouringTag)) colouringTag = null;
  const rerender = (tag) => {
    renamingTag = tag;
    colouringTag = null;
    refreshTagManager();
  };
  renderTagManager(els.tagManager, counts, tagColors, {
    renaming: renamingTag,
    colouring: colouringTag,
    onStartRename: rerender,
    onCancel: () => rerender(null),
    onStartColor: (tag) => {
      renamingTag = null;
      colouringTag = tag;
      refreshTagManager();
    },
    onPickColor: async (tag, color) => {
      setStatus(els.statusMessage, "Saving…");
      try {
        await writeFile(colorFile(), (d) => setTagColor(d, tag, color), { message: "Change tag colour" });
        colouringTag = null;
        refreshList();
        setStatus(els.statusMessage, color ? `Changed the colour of "${tag}".` : `"${tag}" has an automatic colour again.`);
      } catch (err) {
        setStatus(els.statusMessage, describeError(err, "Failed to save"), true);
      }
    },
    onRename: async (from, to) => {
      if (!to || to === from) {
        rerender(null);
        return;
      }
      if (counts.has(to) && !confirm(`"${to}" already exists. Merge "${from}" into it? Restaurants tagged "${from}" will be tagged "${to}" instead.`)) {
        return;
      }
      await saveTagChange((d) => renameTag(d, from, to), "Rename tag", `Renamed "${from}" to "${to}".`, (tag) => (tag === from ? to : tag));
    },
    onDelete: async (tag) => {
      if (!confirm(`Remove the tag "${tag}" from ${counts.get(tag)} restaurant(s)? The restaurants themselves stay.`)) return;
      await saveTagChange((d) => deleteTag(d, tag), "Delete tag", `Removed the tag "${tag}".`, (t) => (t === tag ? null : t));
    },
  });
}

// mapTag(tag) → its new name, or null if it's gone; keeps the list's tag
// filter and the New form's selection in step with the change.
async function saveTagChange(mutate, message, doneText, mapTag) {
  setStatus(els.statusMessage, "Saving…");
  try {
    // Tags live in both files (private restaurants and my personal entries;
    // old-format tags on shared restaurants) — files without it are skipped.
    await writeFile("shared", mutate, { message });
    if (twoFiles()) await writeFile("private", mutate, { message });
    renamingTag = null;
    if (tagFilter) tagFilter = mapTag(tagFilter) || "";
    formTags = [...new Set(formTags.map(mapTag).filter(Boolean))];
    refreshList();
    setStatus(els.statusMessage, doneText);
  } catch (err) {
    setStatus(els.statusMessage, describeError(err, "Failed to save"), true);
  }
}

function initWishlistToggle() {
  els.wishlistCheckbox.addEventListener("change", () => {
    els.visitedFieldsContainer.hidden = els.wishlistCheckbox.checked;
  });
}

// Which tab a matched restaurant lives in, so a match isn't confusing.
function listNameOf(restaurant) {
  if (restaurant.isArchived) return "Archived";
  return restaurant.isRated ? "Rated" : "Wishlist";
}

const REASON_TEXT = { place: "same place", nearby: "similar name, same spot", name: "similar name" };
const MAX_SHOWN_MATCHES = 3;

// Saves new or matched places (import plan format, googleImport.js) into the
// right files (files.js routePlan): the shared file first, then my private
// file (private places, my tags/notes on shared ones, wishlist updates).
async function applyPlan(plan, message) {
  const routed = routePlan(plan, { twoFiles: twoFiles(), fileOf });
  if (routed.shared.length) await writeFile("shared", (d) => applyImport(d, routed.shared), { message });
  if (twoFiles()) {
    await writeFile("private", (d) => applyPersonalChanges(applyImport(d, routed.private), routed), { message });
  }
}

async function runImport(plan) {
  const newCount = plan.filter((p) => p.decision !== "same").length;
  const sameCount = plan.length - newCount;
  setStatus(els.importStatus, "Importing…");
  try {
    await applyPlan(plan, `Import ${plan.length} place(s) from Google Maps`);
    hideImportReview();
    els.importTagInput.value = "";
    refreshList();
    setStatus(
      els.importStatus,
      `Imported ${newCount} new restaurant(s)` +
        (sameCount > 0 ? `; ${sameCount} matched to restaurants you already had.` : ".")
    );
  } catch (err) {
    setStatus(els.importStatus, describeError(err, "Import failed"), true);
  }
}

function hideImportReview() {
  els.importReview.hidden = true;
  els.importReview.textContent = "";
}

// One question per imported place with a similar-name match: "same as
// <existing>" (one option per candidate) or "different". Nothing is saved
// until every question is answered and Import is clicked.
function showImportReview(items, summary) {
  const box = els.importReview;
  box.textContent = "";
  const reviewed = items.filter((i) => i.matches.length > 0);

  const intro = document.createElement("p");
  intro.textContent = `${summary} ${reviewed.length} have a similar name to a restaurant already in your list — is each the same restaurant?`;
  box.appendChild(intro);

  const answers = new Map(); // item -> candidate index, or "different"
  const progress = document.createElement("p");
  progress.className = "hint";
  const importButton = document.createElement("button");
  importButton.type = "button";
  const updateProgress = () => {
    progress.textContent = `${answers.size} of ${reviewed.length} answered.`;
    importButton.disabled = answers.size < reviewed.length;
    importButton.textContent = `Import ${items.length} place(s)`;
  };

  reviewed.forEach((item, index) => {
    const fieldset = document.createElement("fieldset");
    fieldset.className = "review-item";
    const legend = document.createElement("legend");
    legend.textContent = `"${item.restaurant.name}" from the file`;
    fieldset.appendChild(legend);

    const addOption = (labelText, value) => {
      const label = document.createElement("label");
      label.className = "checkbox-label";
      const radio = document.createElement("input");
      radio.type = "radio";
      radio.name = `import-review-${index}`;
      radio.addEventListener("change", () => {
        answers.set(item, value);
        updateProgress();
      });
      label.append(radio, document.createTextNode(labelText));
      fieldset.appendChild(label);
    };
    item.matches
      .slice(0, MAX_SHOWN_MATCHES)
      .forEach((m, i) => addOption(`Same as "${m.restaurant.name}" (in ${listNameOf(m.restaurant)})`, i));
    addOption("Different restaurant", "different");
    box.appendChild(fieldset);
  });

  importButton.addEventListener("click", () => {
    const plan = items.map(({ restaurant, visit, matches }) => {
      if (matches.length === 0) return { restaurant, visit, decision: "add" };
      const answer = answers.get(items.find((i) => i.restaurant === restaurant));
      const shown = matches.slice(0, MAX_SHOWN_MATCHES);
      if (answer === "different") {
        return { restaurant, visit, decision: "add", differentFrom: shown.map((m) => m.restaurant.id) };
      }
      return { restaurant, visit, decision: "same", sameAs: shown[answer].restaurant.id };
    });
    runImport(plan);
  });

  const cancelButton = document.createElement("button");
  cancelButton.type = "button";
  cancelButton.textContent = "Cancel import";
  cancelButton.addEventListener("click", () => {
    hideImportReview();
    setStatus(els.importStatus, "Import cancelled.");
  });

  const actions = document.createElement("div");
  actions.className = "form-actions";
  actions.append(importButton, cancelButton);
  box.append(progress, actions);
  updateProgress();
  box.hidden = false;
}

function initImport() {
  document.getElementById("section-import").hidden = !SHOW_GOOGLE_IMPORT;
  els.importFileInput.addEventListener("change", async () => {
    const file = els.importFileInput.files[0];
    if (!file) return;
    hideImportReview();

    if (!els.importTagInput.value.trim()) {
      els.importTagInput.value = file.name.replace(/\.csv$/i, "");
    }

    if (!hasCompleteSettings()) {
      setStatus(els.importStatus, "Set your data repo and token in Settings first.", true);
      els.importFileInput.value = "";
      return;
    }

    setStatus(els.importStatus, "Reading file…");
    try {
      const text = await decodeImportFile(file);
      const { entries, error } = parseGoogleMapsExport(text);
      if (error) {
        setStatus(els.importStatus, error, true);
        return;
      }
      if (entries.length === 0) {
        setStatus(els.importStatus, "No places found in that file.", true);
        return;
      }

      const knownUrls = new Set(doc.restaurants.map((r) => (r.google_maps_url || "").trim()).filter(Boolean));
      const knownPlaceKeys = new Set(doc.restaurants.map((r) => extractPlaceKey(r.google_maps_url)).filter(Boolean));
      const isKnownPlace = (url) => {
        const key = extractPlaceKey(url);
        return knownUrls.has(url.trim()) || (key !== null && knownPlaceKeys.has(key));
      };
      const bulkTag = els.importTagInput.value.trim();
      const { items: built, skippedDuplicates } = buildImport(entries, {
        createdBy: currentUser || "unknown",
        isKnownPlace,
        generateId,
        bulkTag,
      });

      if (built.length === 0) {
        setStatus(els.importStatus, `Nothing new to import (${skippedDuplicates} already in your list).`, true);
        return;
      }

      // Same-place matches were already skipped above; anything still
      // matching is reviewed before saving.
      const matchExisting = createMatcher(currentViews());
      const items = built.map((item) => ({ ...item, matches: matchExisting(item.restaurant) }));

      const ratedCount = built.filter((i) => i.visit).length;
      const summary =
        `Found ${entries.length} place(s) in the file: ${ratedCount} rated, ${built.length - ratedCount} wishlist.` +
        (skippedDuplicates > 0 ? ` ${skippedDuplicates} already in your list (same Google Maps place) will be skipped.` : "") +
        (bulkTag ? ` All will be tagged "${bulkTag}".` : "");

      if (items.some((i) => i.matches.length > 0)) {
        showImportReview(items, summary);
        setStatus(els.importStatus, "");
        return;
      }

      if (!confirm(`${summary}\n\nImport ${built.length} new place(s)?`)) {
        setStatus(els.importStatus, "Import cancelled.");
        return;
      }
      await runImport(items.map(({ restaurant, visit }) => ({ restaurant, visit, decision: "add" })));
    } catch (err) {
      setStatus(els.importStatus, describeError(err, "Import failed"), true);
    } finally {
      els.importFileInput.value = "";
    }
  });
}

function initPickers() {
  renderStarPicker(els.ratingPicker, () => {});
}

function initSettingsPanel() {
  document.getElementById("app-version").textContent = `App version: ${APP_VERSION}`;
  els.migrateButton.addEventListener("click", runMigration);
  els.nicknameForm.addEventListener("submit", (e) => {
    e.preventDefault();
    saveNickname();
  });
  const current = getSettings();
  if (current.owner && current.repo) {
    els.dataRepoInput.value = `${current.owner}/${current.repo}`;
  }
  if (current.privateOwner && current.privateRepo) {
    els.privateRepoInput.value = `${current.privateOwner}/${current.privateRepo}`;
  }
  updateSettingsStatus();
  // Settings sections start closed, except this one while it still needs filling in.
  if (!hasCompleteSettings()) document.getElementById("section-repo").open = true;

  els.settingsForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const repoValue = els.dataRepoInput.value.trim();
    const parsed = repoValue ? parseRepoInput(repoValue) : null;
    if (repoValue && !parsed) {
      setStatus(
        els.settingsStatus,
        "Couldn't read a GitHub repo from the Shared data repo field. Enter owner/repo, or paste the repo's GitHub link. Nothing was saved.",
        true
      );
      return;
    }
    // The private repo is optional: an empty field removes it.
    const privateValue = els.privateRepoInput.value.trim();
    const privateParsed = privateValue ? parseRepoInput(privateValue) : null;
    if (privateValue && !privateParsed) {
      setStatus(els.settingsStatus, "Couldn't read a GitHub repo from the My private repo field. Nothing was saved.", true);
      return;
    }
    const sharedNow = parsed || { owner: getSettings().owner, repo: getSettings().repo };
    if (privateParsed && privateParsed.owner === sharedNow.owner && privateParsed.repo === sharedNow.repo) {
      setStatus(els.settingsStatus, "The private repo must be a different repo than the shared one. Nothing was saved.", true);
      return;
    }
    savePrivateRepo(privateParsed);
    els.privateRepoInput.value = privateParsed ? `${privateParsed.owner}/${privateParsed.repo}` : "";
    saveSettings({
      owner: parsed?.owner,
      repo: parsed?.repo,
      // Pasted tokens often carry stray whitespace/newlines, which would end up in the Authorization header.
      token: els.tokenInput.value.trim(),
    });
    if (parsed) {
      els.dataRepoInput.value = `${parsed.owner}/${parsed.repo}`;
    }
    els.tokenInput.value = "";
    updateSettingsStatus();
    refreshWelcome();
    await resolveCurrentUser();
    if (hasCompleteSettings()) {
      await loadData();
    }
  });

  els.removeTokenButton.addEventListener("click", () => {
    removeToken();
    els.tokenInput.value = "";
    updateSettingsStatus();
    refreshWelcome();
  });
}

// Without a working setup the List tab shows the welcome page with the
// steps for joining (so the app link alone is enough to send a friend):
// repo or token missing, or the last load failed because of them.
function welcomeNeeded() {
  return !hasCompleteSettings() || setupProblem;
}

function refreshWelcome() {
  const needed = welcomeNeeded();
  document.getElementById("welcome-panel").hidden = !needed;
  els.listPanel.hidden = needed || !els.detailPanel.hidden;
}

function initWelcome() {
  document.getElementById("btn-welcome-settings").addEventListener("click", () => {
    showTab("settings");
    document.getElementById("section-repo").open = true;
    document.querySelector(".token-help").open = true;
  });
  refreshWelcome();
}

function updateSettingsStatus() {
  const { owner, repo, token, privateOwner, privateRepo } = getSettings();
  const parts = [];
  parts.push(owner && repo ? `Shared data repo: ${owner}/${repo}.` : "Shared data repo not set.");
  parts.push(privateOwner && privateRepo ? `Private repo: ${privateOwner}/${privateRepo}.` : "No private repo.");
  parts.push(token ? "Token saved." : "No token saved.");
  setStatus(els.settingsStatus, parts.join(" "));
}

// Read fresh from the form every time it's needed (incl. from the duplicate
// warning's buttons), so edits made while the warning is shown aren't lost.
// Returns { restaurant, visit } — visit is null for "haven't been yet".
function buildFromForm() {
  const restaurant = {
    id: generateId(),
    name: els.nameInput.value.trim(),
    tags: formTags,
    note: els.noteInput.value.trim(),
    ...stamp(),
  };
  if (formLocation) Object.assign(restaurant, formLocation);
  if (els.wishlistCheckbox.checked) return { restaurant, visit: null };
  const visit = {
    id: generateId(),
    restaurant_id: restaurant.id,
    rating: Number(els.ratingPicker.dataset.value || 0),
    comment: els.commentInput.value.trim(),
    visited_at: els.visitedAtInput.value || new Date().toISOString().slice(0, 10),
    ...stamp(),
  };
  return { restaurant, visit };
}

function hideDuplicateWarning() {
  els.duplicateWarning.hidden = true;
  els.duplicateWarning.textContent = "";
}

function showDuplicateWarning(matches, hasVisit) {
  const box = els.duplicateWarning;
  box.textContent = "";

  const intro = document.createElement("p");
  intro.textContent =
    matches.length === 1
      ? `This looks like "${matches[0].restaurant.name}", already in your ${listNameOf(matches[0].restaurant)} list (${REASON_TEXT[matches[0].reason]}).`
      : "This looks like a restaurant already in your list:";
  box.appendChild(intro);

  const actions = document.createElement("div");
  actions.className = "form-actions duplicate-actions";
  for (const { restaurant, reason } of matches.slice(0, MAX_SHOWN_MATCHES)) {
    const button = document.createElement("button");
    button.type = "button";
    const where = matches.length === 1 ? "" : ` (in ${listNameOf(restaurant)}, ${REASON_TEXT[reason]})`;
    // With a visit: add it there. Without one: just bring the tags/note/link
    // over to the existing restaurant.
    button.textContent = hasVisit
      ? `Add as another visit to "${restaurant.name}"${where}`
      : `It's "${restaurant.name}" — keep that one${where}`;
    button.addEventListener("click", () => saveFromForm({ decision: "same", sameAs: restaurant.id }));
    actions.appendChild(button);
  }
  const separate = document.createElement("button");
  separate.type = "button";
  separate.textContent = "Save separately";
  // Remembered (not_same_as), so these pairs aren't flagged again later.
  const matchedIds = matches.map((m) => m.restaurant.id);
  separate.addEventListener("click", () => saveFromForm({ decision: "add", differentFrom: matchedIds }));
  const cancel = document.createElement("button");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  cancel.addEventListener("click", hideDuplicateWarning);
  actions.append(separate, cancel);
  box.appendChild(actions);

  box.hidden = false;
}

// Saving from the New form uses the same "apply" logic as the import: add a
// new restaurant (optionally remembered as different from some), or treat
// it as an existing one ("same": fills missing info, adds the visit).
async function saveFromForm({ decision, sameAs, differentFrom }) {
  hideDuplicateWarning();
  const { restaurant, visit } = buildFromForm();
  setStatus(els.statusMessage, "Saving…");
  try {
    await applyPlan(
      [{ restaurant, visit, decision, sameAs, differentFrom }],
      visit ? `Add visit to ${restaurant.name || "restaurant"}` : `Add ${restaurant.name || "restaurant"} to wishlist`
    );
    els.ratingForm.reset();
    els.ratingPicker.dataset.value = "0";
    els.visitedFieldsContainer.hidden = false;
    formLocation = null;
    updateFormLocationHint();
    formTags = [];
    initPickers();
    refreshList();
    showTab("list");
    setStatus(els.statusMessage, visit ? "Saved." : "Added to wishlist.");
  } catch (err) {
    setStatus(els.statusMessage, describeError(err, "Failed to save"), true);
  }
}

function initRatingForm() {
  els.ratingForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    hideDuplicateWarning();

    if (!hasCompleteSettings()) {
      setStatus(els.statusMessage, "Set your data repo and token in Settings before saving.", true);
      return;
    }

    const { restaurant, visit } = buildFromForm();
    const matches = createMatcher(currentViews())(restaurant);
    if (matches.length > 0) {
      showDuplicateWarning(matches, Boolean(visit));
      return;
    }
    await saveFromForm({ decision: "add" });
  });
}

// Shows the current view's sort options and state in the shared controls.
function syncSortControls() {
  const options = SORT_OPTIONS[listView];
  const { field, dir } = sortState[listView];
  if (els.sortFieldSelect.dataset.view !== listView) {
    els.sortFieldSelect.textContent = "";
    for (const [value, label] of options) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = label;
      els.sortFieldSelect.appendChild(option);
    }
    els.sortFieldSelect.dataset.view = listView;
  }
  els.sortFieldSelect.value = field;
  els.sortDirButton.textContent = dir === "desc" ? "↓" : "↑";
  els.sortDirButton.dataset.dir = dir;
  els.updateLocationButton.hidden = field !== "distance";
}

function initSortControls() {
  els.sortFieldSelect.addEventListener("change", () => {
    const field = els.sortFieldSelect.value;
    sortState[listView].field = field;
    if (field === "distance") {
      sortState[listView].dir = "asc"; // nearest first
      // Choosing this sort is the tap that asks for the position.
      if (!lastPosition()) useMyLocation();
    }
    refreshList();
  });
  els.updateLocationButton.addEventListener("click", () => useMyLocation());
  els.cityFilter.addEventListener("change", () => {
    cityFilter = els.cityFilter.value;
    selectedIds.clear();
    refreshList();
  });
  els.personFilter.addEventListener("change", () => setPersonFilter(els.personFilter.value));
  els.mapPersonFilter.addEventListener("change", () => setPersonFilter(els.mapPersonFilter.value));

  els.sortDirButton.addEventListener("click", () => {
    const state = sortState[listView];
    state.dir = state.dir === "desc" ? "asc" : "desc";
    refreshList();
  });
}

// Asks the app's own site (GitHub Pages, same origin — no other service)
// which APP_VERSION is live, bypassing the browser cache. Silent on
// failure: being offline isn't worth an error message here.
// Shows the update banner if the live app.js has another version. Returns
// true (newer version), false (up to date) or null (couldn't check).
async function checkForAppUpdate() {
  try {
    const response = await fetch("js/app.js", { cache: "no-store" });
    if (!response.ok) return null;
    const live = (await response.text()).match(/const APP_VERSION = "([^"]+)"/)?.[1];
    els.updateBanner.hidden = !live || live === APP_VERSION;
    return live ? live !== APP_VERSION : null;
  } catch {
    // offline or similar — try again on the next refresh
    return null;
  }
}

// Re-downloads every same-origin file this page loaded (page, CSS, all JS
// modules) into the browser cache, then reloads, so no stale module is left.
async function updateApp() {
  els.updateButton.disabled = true;
  const urls = new Set([
    location.href.split("#")[0],
    ...performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((url) => url.startsWith(location.origin)),
  ]);
  await Promise.all([...urls].map((url) => fetch(url, { cache: "reload" }).catch(() => {})));
  location.reload();
}

function initToolbar() {
  els.updateButton.addEventListener("click", updateApp);
  els.refreshButton.addEventListener("click", async () => {
    if (hasCompleteSettings()) {
      checkForAppUpdate();
      loadData();
      return;
    }
    // Before setup there's no data to load — only the app itself to check.
    setStatus(els.statusMessage, "Checking for a new app version…");
    const newer = await checkForAppUpdate();
    setStatus(
      els.statusMessage,
      newer
        ? "A new version of the app is available — tap Update now."
        : newer === false
          ? `The app is up to date (version ${APP_VERSION}). Nothing to load yet — finish the setup steps below first.`
          : "Couldn't check for a new app version (offline?). Nothing to load yet — finish the setup steps below first."
    );
  });
  els.exportButton.addEventListener("click", () => {
    if (doc.restaurants.length === 0) {
      setStatus(els.statusMessage, "Nothing to export yet.", true);
      return;
    }
    downloadCsv(restaurantsToCsv(currentViews()));
    setStatus(els.statusMessage, `Exported ${doc.restaurants.length} restaurant(s), ${doc.visits.length} visit(s) as CSV.`);
  });
}

async function init() {
  initTabs();
  initPickers();
  initSettingsPanel();
  initWelcome();
  initThemeChoice();
  initImport();
  initMapPicking();
  initLocatePanel();
  initRestorePanel();
  initWishlistToggle();
  initRatingForm();
  initSortControls();
  initToolbar();
  initDetailView();
  initViewToggle();
  initBulkActions();
  initBulkTags();
  initListFilters();
  refreshList();
  checkForAppUpdate();
  if (!hasCompleteSettings()) {
    setStatus(els.statusMessage, "Not set up yet — see the steps below.");
    return;
  }
  await resolveCurrentUser();
  await loadData();
}

init();
