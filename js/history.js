// Restaurant detail view: full visit history, a rating-over-time
// chart (hand-rolled SVG, see CLAUDE.md Section 13), and the
// "Open in Google Maps" action. All user-supplied text is set via
// textContent, never innerHTML (see CLAUDE.md Section 4.1).

import { buildStarsDisplay, buildTagDot, formatDate, renderStarPicker, renderTagPicker } from "./render.js";
import { googleMapsLinksFor } from "./maps.js";
import { hasLocation } from "./data.js";

const SVG_NS = "http://www.w3.org/2000/svg";

// The rating-over-time chart is hidden since 2026-11-29 (too complicated
// for now); the code stays — set this to true to bring it back.
const SHOW_RATING_CHART = false;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  Object.assign(node, props);
  for (const child of children) node.appendChild(child);
  return node;
}

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    node.setAttribute(key, value);
  }
  return node;
}

// The restaurant's ratings over time (oldest left): rating on a 0–5 axis,
// dates along the bottom. Returns null if there's nothing to plot.
const CHART = {
  width: 320,
  padLeft: 34,
  padRight: 14,
  rating: { top: 22, height: 80 },
  dateLabelY: 120,
  height: 128,
};

export function buildHistoryChart(visits) {
  const rated = visits
    .filter((v) => v.rating !== null && v.rating !== undefined)
    .sort((a, b) => (a.visited_at || "").localeCompare(b.visited_at || ""));
  if (rated.length === 0) return null;

  const svg = svgEl("svg", {
    viewBox: `0 0 ${CHART.width} ${CHART.height}`,
    width: "100%",
    role: "img",
    "aria-label": "Rating over time",
    class: "history-chart",
  });

  // Points are inset from both ends so they don't sit on the y-axis and
  // the outermost date labels aren't clipped.
  const inset = 24;
  const plotWidth = CHART.width - CHART.padLeft - CHART.padRight - 2 * inset;
  const xAt = (i) =>
    CHART.padLeft + inset + (rated.length === 1 ? plotWidth / 2 : (i * plotWidth) / (rated.length - 1));

  function text(x, y, content, attrs = {}) {
    const t = svgEl("text", { x, y, "font-size": 10, fill: "currentColor", ...attrs });
    t.textContent = content;
    svg.appendChild(t);
  }

  function line(x1, y1, x2, y2, attrs = {}) {
    svg.appendChild(svgEl("line", { x1, y1, x2, y2, stroke: "currentColor", ...attrs }));
  }

  // One plot: title, y-axis with tick labels + faint grid, x-axis, data.
  function plot({ top, height }, title, ticks, min, max, values, color) {
    const yAt = (v) => top + height - ((v - min) / (max - min)) * height;
    text(0, top - 8, title, { "font-weight": 600 });
    for (const { value, label } of ticks) {
      const y = yAt(value);
      line(CHART.padLeft, y, CHART.width - CHART.padRight, y, { "stroke-opacity": 0.12 });
      text(CHART.padLeft - 6, y + 3.5, label, { "text-anchor": "end", "fill-opacity": 0.7 });
    }
    line(CHART.padLeft, top, CHART.padLeft, top + height, { "stroke-opacity": 0.5 });
    line(CHART.padLeft, top + height, CHART.width - CHART.padRight, top + height, { "stroke-opacity": 0.5 });

    const points = values
      .map((v, i) => (v === null || v === undefined || v < min ? null : { x: xAt(i), y: yAt(Math.min(max, v)) }))
      .filter(Boolean);
    if (points.length > 1) {
      svg.appendChild(
        svgEl("polyline", {
          points: points.map((p) => `${p.x},${p.y}`).join(" "),
          fill: "none",
          stroke: color,
          "stroke-width": 2,
        })
      );
    }
    for (const p of points) svg.appendChild(svgEl("circle", { cx: p.x, cy: p.y, r: 3.5, fill: color }));
  }

  plot(
    CHART.rating,
    "Rating",
    [0, 1, 2, 3, 4, 5].map((v) => ({ value: v, label: `${v}★` })),
    0,
    5,
    rated.map((v) => v.rating),
    "currentColor" // the scheme's text colour
  );

  // Date labels under the x-axis; thinned out so they never overlap.
  const every = Math.ceil(rated.length / 5);
  rated.forEach((v, i) => {
    if (i % every !== 0 && i !== rated.length - 1) return;
    text(xAt(i), CHART.dateLabelY, formatDate(v.visited_at), { "text-anchor": "middle", "font-size": 9, "fill-opacity": 0.7 });
  });

  return svg;
}

// One visit as a two-line card: date, stars and actions on top;
// the comment underneath (if any). `who` = the person's name when several
// people use the app; Edit/Delete only on my own visits (`canEdit`).
function renderVisitCard(visit, { onEdit, onDelete, canEdit = true, who = "" }) {
  const card = el("div", { className: "visit-card" });

  const editButton = el("button", { type: "button", textContent: "Edit" });
  editButton.addEventListener("click", () => onEdit(visit.id));
  const deleteButton = el("button", { type: "button", textContent: "Delete" });
  deleteButton.addEventListener("click", () => {
    if (confirm(`Delete this visit (${formatDate(visit.visited_at) || "no date"})?`)) {
      onDelete(visit.id);
    }
  });

  card.appendChild(
    el("div", { className: "visit-line" }, [
      el("span", { className: "visit-date", textContent: formatDate(visit.visited_at) || "—" }),
      ...(who ? [el("span", { className: "visit-who", textContent: who })] : []),
      buildStarsDisplay(visit.rating ?? 0),
      el("span", { className: "visit-actions" }, canEdit ? [editButton, deleteButton] : []),
    ])
  );
  if (visit.comment) {
    card.appendChild(
      el("div", { className: "visit-line visit-details" }, [
        el("span", { className: "visit-comment", textContent: visit.comment }),
      ])
    );
  }
  return card;
}

function labeled(labelText, control) {
  return el("label", { className: "edit-field" }, [document.createTextNode(labelText), control]);
}

// Form for a visit: a new one (visit = null) or editing an existing one.
// onSave(fields) gets { rating, comment, visited_at }.
function renderVisitForm(visit, { onSave, onCancel }) {
  const card = el("div", { className: "visit-card visit-edit" });

  const ratingPicker = el("span", { className: "star-picker" });
  ratingPicker.dataset.value = String(visit?.rating ?? 0);
  renderStarPicker(ratingPicker, () => {});

  const commentInput = el("textarea", { rows: 2, value: visit?.comment || "", placeholder: "How was it?" });
  const dateInput = el("input", { type: "date", value: visit?.visited_at || new Date().toISOString().slice(0, 10) });

  const saveButton = el("button", { type: "button", textContent: visit ? "Save" : "Add visit" });
  saveButton.addEventListener("click", () => {
    onSave({
      rating: Number(ratingPicker.dataset.value || 0),
      comment: commentInput.value.trim(),
      visited_at: dateInput.value || new Date().toISOString().slice(0, 10),
    });
  });
  const cancelButton = el("button", { type: "button", textContent: "Cancel" });
  cancelButton.addEventListener("click", onCancel);

  card.append(
    el("div", { className: "edit-fields" }, [
      labeled("Rating", ratingPicker),
      labeled("Comment", commentInput),
      labeled("Visit date", dateInput),
    ]),
    el("div", { className: "form-actions" }, [saveButton, cancelButton])
  );
  return card;
}

// Edit form for the restaurant itself (not a visit): name, tags, note,
// plus "Delete restaurant". The location is changed via "Set location".
function renderRestaurantForm(restaurant, allTags, tagColors, { onSave, onCancel, onDelete, onArchive, deleteBlocked }) {
  const card = el("div", { className: "visit-card visit-edit" });
  const nameInput = el("input", { type: "text", value: restaurant.name || "" });
  const noteInput = el("textarea", { rows: 2, value: restaurant.note || "", placeholder: "e.g. who recommended it" });

  let selectedTags = [...(restaurant.tags || [])];
  const tagsContainer = el("div", { className: "tag-picker" });
  const refreshTags = () =>
    renderTagPicker(
      tagsContainer,
      allTags,
      selectedTags,
      (next) => {
        selectedTags = next;
        refreshTags();
      },
      tagColors
    );
  refreshTags();

  const saveButton = el("button", { type: "button", textContent: "Save" });
  saveButton.addEventListener("click", () => {
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      return;
    }
    onSave({
      name,
      note: noteInput.value.trim(),
      tags: selectedTags,
    });
  });
  const cancelButton = el("button", { type: "button", textContent: "Cancel" });
  cancelButton.addEventListener("click", onCancel);
  // Archive = closed for good, but kept for the record (not deleted).
  const archiveButton = el("button", {
    type: "button",
    textContent: restaurant.isArchived ? "Unarchive (open again)" : "Archive (closed)",
  });
  archiveButton.addEventListener("click", () => {
    onArchive(!restaurant.isArchived);
  });
  const deleteButton = el("button", { type: "button", textContent: "Delete restaurant", className: "danger-btn" });
  // Friends' ratings are never deleted along with it (Section 10.3).
  deleteButton.disabled = Boolean(deleteBlocked);
  deleteButton.title = deleteBlocked || "";
  deleteButton.addEventListener("click", () => {
    const visits = restaurant.visits.length;
    if (confirm(`Delete "${restaurant.name}"${visits ? ` and its ${visits} visit(s)` : ""}? This cannot be undone.`)) {
      onDelete();
    }
  });

  card.append(
    el("div", { className: "edit-fields" }, [
      labeled("Name", nameInput),
      labeled("Tags", tagsContainer),
      labeled("Note", noteInput),
    ]),
    el("div", { className: "form-actions" }, [saveButton, cancelButton, archiveButton, deleteButton]),
    ...(deleteBlocked ? [el("p", { className: "hint", textContent: deleteBlocked })] : [])
  );
  return card;
}

// "🔒 Private" / "👥 Shared" with the button to switch (Section 10.3). Before
// sharing, possible duplicates among the shared restaurants are offered:
// add my visits to one of them, or share it as a separate restaurant.
function renderVisibility(restaurant, callbacks, ui) {
  const box = el("div", { className: "visibility-row" });
  const isPrivate = restaurant.visibility === "private";
  box.appendChild(
    el("span", {
      className: "hint",
      textContent: isPrivate ? "🔒 Private — only you can see it" : "👥 Shared — your friends can see it",
    })
  );
  if (isPrivate && ui.sharingMatches) {
    const choices = el("div", { className: "sharing-choices" }, [
      el("p", { className: "hint", textContent: "A shared restaurant looks like this one. Is it the same?" }),
    ]);
    for (const match of ui.sharingMatches) {
      const same = el("button", { type: "button", textContent: `Same as "${match.name}" — add my visits there` });
      same.addEventListener("click", () => callbacks.onShareInto(match.id, []));
      choices.appendChild(same);
    }
    const separate = el("button", { type: "button", textContent: "Different — share as a separate restaurant" });
    separate.addEventListener("click", () =>
      callbacks.onShareInto(
        null,
        ui.sharingMatches.map((m) => m.id)
      )
    );
    const cancel = el("button", { type: "button", textContent: "Cancel" });
    cancel.addEventListener("click", callbacks.onCancel);
    choices.append(separate, cancel);
    box.appendChild(choices);
    return box;
  }
  const toggle = el("button", { type: "button", className: "small-btn", textContent: isPrivate ? "Share with friends" : "Make private" });
  if (isPrivate) {
    toggle.addEventListener("click", callbacks.onMakeShared);
  } else if (callbacks.visibility.canMakePrivate) {
    toggle.addEventListener("click", callbacks.onMakePrivate);
  } else {
    toggle.disabled = true;
    toggle.title = callbacks.visibility.whyNot || "";
  }
  box.appendChild(toggle);
  if (!isPrivate && !callbacks.visibility.canMakePrivate && callbacks.visibility.whyNot) {
    box.appendChild(el("span", { className: "hint", textContent: callbacks.visibility.whyNot }));
  }
  return box;
}

// Detail view of one restaurant (CLAUDE.md Section 9.4). `restaurant` is a
// restaurant view (data.js). `ui` = { editingRestaurant, addingVisit,
// editingVisitId }. callbacks: onOpenMaps(url), onShowOnMap(),
// onSetLocation(), onEditRestaurant(),
// onSaveRestaurant(changes), onDeleteRestaurant(), onArchive(archived),
// onAddVisit(),
// onSaveNewVisit(fields), onEditVisit(id), onSaveVisit(id, fields),
// onDeleteVisit(id), onCancel() (closes whichever form is open).
// Several people (Section 10): `callbacks.people` = { show, nameOf(login),
// isMine(login) } — names, each person's latest rating, Edit/Delete only
// on my visits; `callbacks.deleteBlocked` = why it can't be deleted (or
// null); `callbacks.wishlist` = { on, onToggle } for a shared restaurant
// I haven't rated (or null).
// With a private repo (Section 10): `callbacks.visibility` = { canMakePrivate,
// whyNot } plus onMakeShared(), onShareInto(id | null, differentFrom),
// onMakePrivate(); `ui.sharingMatches` = shared restaurants this one
// looks like, shown as choices before it's shared.
export function renderRestaurantDetail(container, restaurant, callbacks, ui, allTags = [], tagColors = new Map()) {
  container.textContent = "";

  container.appendChild(el("h2", { textContent: restaurant.name }));
  if (restaurant.isArchived) {
    container.appendChild(
      el("p", {
        className: "archived-note",
        textContent: `Archived (closed) since ${formatDate(restaurant.archived_at)}. Not shown in Rated, Wishlist or on the map. To undo: Edit restaurant → Unarchive.`,
      })
    );
  }
  if (callbacks.visibility && !ui.editingRestaurant) container.appendChild(renderVisibility(restaurant, callbacks, ui));

  if (ui.editingRestaurant) {
    container.appendChild(
      renderRestaurantForm(restaurant, allTags, tagColors, {
        onSave: callbacks.onSaveRestaurant,
        onCancel: callbacks.onCancel,
        onDelete: callbacks.onDeleteRestaurant,
        onArchive: callbacks.onArchive,
        deleteBlocked: callbacks.deleteBlocked,
      })
    );
  } else {
    const info = el("div", { className: "restaurant-info" });
    if (restaurant.tags.length) {
      info.appendChild(
        el(
          "div",
          { className: "visit-line" },
          restaurant.tags.map((tag) =>
            el("span", { className: "tag-chip" }, [buildTagDot(tag, tagColors), document.createTextNode(tag)])
          )
        )
      );
    }
    if (restaurant.note) info.appendChild(el("p", { className: "restaurant-note", textContent: restaurant.note }));
    container.appendChild(info);

    // Location row: address (or a plain status) + map actions.
    const located = hasLocation(restaurant);
    const locationRow = el("div", { className: "location-row" }, [
      el("span", {
        className: "hint",
        textContent: located ? `📍 ${restaurant.address || "Location set"}` : "No location yet",
      }),
    ]);
    if (located && !restaurant.isArchived) {
      const showButton = el("button", { type: "button", textContent: "Show on map" });
      showButton.addEventListener("click", callbacks.onShowOnMap);
      locationRow.appendChild(showButton);
    }
    const setButton = el("button", { type: "button", textContent: located ? "Change location" : "Set location" });
    setButton.addEventListener("click", callbacks.onSetLocation);
    locationRow.appendChild(setButton);
    container.appendChild(locationRow);

    // Two separate ways into Google Maps (by address, and by the saved
    // link if there is one), so they can be compared.
    const { search, savedLink } = googleMapsLinksFor(restaurant);
    const actions = [];
    if (search) {
      const searchButton = el("button", { type: "button", textContent: `Google Maps (${search.by})` });
      searchButton.addEventListener("click", () => callbacks.onOpenMaps(search.url));
      actions.push(searchButton);
    }
    if (savedLink) {
      const linkButton = el("button", { type: "button", textContent: "Google Maps (saved link)" });
      linkButton.addEventListener("click", () => callbacks.onOpenMaps(savedLink));
      actions.push(linkButton);
    }
    const editButton = el("button", { type: "button", textContent: "Edit restaurant" });
    editButton.addEventListener("click", callbacks.onEditRestaurant);
    actions.push(editButton);
    if (callbacks.wishlist) {
      const wishButton = el("button", {
        type: "button",
        textContent: callbacks.wishlist.on ? "Remove from my wishlist" : "Add to my wishlist",
      });
      wishButton.addEventListener("click", callbacks.wishlist.onToggle);
      actions.push(wishButton);
    }
    container.appendChild(el("div", { className: "form-actions detail-actions" }, actions));
  }

  // Each person's latest rating, when several people rated it.
  const people = callbacks.people;
  if (people?.show && restaurant.byPerson && restaurant.byPerson.size > 1) {
    const parts = [...restaurant.byPerson.values()].map((v) => `${people.nameOf(v.created_by)} ${v.rating}★`);
    container.appendChild(
      el("p", {
        className: "people-ratings",
        textContent: `${parts.join(" · ")} — average ${restaurant.average.toFixed(1)}★`,
      })
    );
  }

  if (SHOW_RATING_CHART && restaurant.visits.length > 0) {
    const chartContainer = el("div", { className: "chart-container" });
    chartContainer.appendChild(buildHistoryChart(restaurant.visits));
    container.appendChild(chartContainer);
  }

  const visitsHeader = el("div", { className: "visits-header" }, [el("h3", { textContent: "Visits" })]);
  if (!ui.addingVisit) {
    const addButton = el("button", { type: "button", textContent: "Add visit" });
    addButton.addEventListener("click", callbacks.onAddVisit);
    visitsHeader.appendChild(addButton);
  }
  container.appendChild(visitsHeader);

  const list = el("div", { className: "visit-list" });
  if (ui.addingVisit) {
    list.appendChild(renderVisitForm(null, { onSave: callbacks.onSaveNewVisit, onCancel: callbacks.onCancel }));
  }
  if (restaurant.visits.length === 0 && !ui.addingVisit) {
    list.appendChild(el("p", { className: "hint", textContent: "Not visited yet — it's on your wishlist." }));
  }
  for (const visit of restaurant.visits) {
    list.appendChild(
      visit.id === ui.editingVisitId
        ? renderVisitForm(visit, {
            onSave: (fields) => callbacks.onSaveVisit(visit.id, fields),
            onCancel: callbacks.onCancel,
          })
        : renderVisitCard(visit, {
            onEdit: callbacks.onEditVisit,
            onDelete: callbacks.onDeleteVisit,
            canEdit: !people || people.isMine(visit.created_by),
            who: people?.show ? people.nameOf(visit.created_by) : "",
          })
    );
  }
  container.appendChild(list);
}
