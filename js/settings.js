// Local-only runtime settings: data repo owner/name and personal access token.
// Never hardcoded, never sent anywhere except as part of GitHub API calls the
// user's own token authorizes (see CLAUDE.md Section 3.1).

const KEY_OWNER = "foodlog_owner";
const KEY_REPO = "foodlog_repo";
const KEY_TOKEN = "foodlog_token";
// My private repo (Phase 2, CLAUDE.md Section 10.1) — optional.
const KEY_PRIVATE_OWNER = "foodlog_private_owner";
const KEY_PRIVATE_REPO = "foodlog_private_repo";

export function getSettings() {
  return {
    owner: localStorage.getItem(KEY_OWNER) || "",
    repo: localStorage.getItem(KEY_REPO) || "",
    token: localStorage.getItem(KEY_TOKEN) || "",
    privateOwner: localStorage.getItem(KEY_PRIVATE_OWNER) || "",
    privateRepo: localStorage.getItem(KEY_PRIVATE_REPO) || "",
  };
}

export function saveSettings({ owner, repo, token }) {
  if (owner) localStorage.setItem(KEY_OWNER, owner);
  if (repo) localStorage.setItem(KEY_REPO, repo);
  if (token) localStorage.setItem(KEY_TOKEN, token);
}

// Sets the private repo, or removes it with null.
export function savePrivateRepo(parsed) {
  if (parsed) {
    localStorage.setItem(KEY_PRIVATE_OWNER, parsed.owner);
    localStorage.setItem(KEY_PRIVATE_REPO, parsed.repo);
  } else {
    localStorage.removeItem(KEY_PRIVATE_OWNER);
    localStorage.removeItem(KEY_PRIVATE_REPO);
  }
}

export function hasPrivateRepo() {
  const { privateOwner, privateRepo } = getSettings();
  return Boolean(privateOwner && privateRepo);
}

export function removeToken() {
  localStorage.removeItem(KEY_TOKEN);
}

// Whether the List shows a third "Archived" view (closed restaurants).
// Off by default: archived places are meant to stay out of the way.
const KEY_SHOW_ARCHIVED = "foodlog_show_archived";

export function getShowArchived() {
  return localStorage.getItem(KEY_SHOW_ARCHIVED) === "1";
}

export function saveShowArchived(show) {
  if (show) localStorage.setItem(KEY_SHOW_ARCHIVED, "1");
  else localStorage.removeItem(KEY_SHOW_ARCHIVED);
}

// Colour scheme (Section 9.1): "foodlog" (default), "light" or "dark".
// js/theme.js reads the same key before the page is drawn.
const KEY_THEME = "foodlog_theme";
export const THEMES = ["foodlog", "light", "dark"];

export function getTheme() {
  const saved = localStorage.getItem(KEY_THEME);
  return THEMES.includes(saved) ? saved : "foodlog";
}

export function saveTheme(theme) {
  if (theme === "foodlog") localStorage.removeItem(KEY_THEME);
  else if (THEMES.includes(theme)) localStorage.setItem(KEY_THEME, theme);
}

// Last area typed into "Find locations" (Section 9.7) — only suggested
// next time, never hardcoded.
const KEY_LOCATE_AREA = "foodlog_locate_area";

export function getLocateArea() {
  return localStorage.getItem(KEY_LOCATE_AREA) || "";
}

export function saveLocateArea(area) {
  localStorage.setItem(KEY_LOCATE_AREA, area);
}

const OWNER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const REPO_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;

// Accepts "owner/repo", a GitHub page link (https://github.com/owner/repo,
// with or without extra path), or a clone URL (…/repo.git or
// git@github.com:owner/repo.git). Returns { owner, repo } or null.
export function parseRepoInput(value) {
  let s = (value || "").trim();
  s = s.replace(/^git@github\.com:/i, "");
  s = s.replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "");
  s = s.replace(/[?#].*$/, "");
  const parts = s.split("/").filter(Boolean);
  if (parts.length < 2) return null;
  const owner = parts[0];
  const repo = parts[1].replace(/\.git$/i, "");
  if (!OWNER_PATTERN.test(owner) || !REPO_PATTERN.test(repo) || repo === "." || repo === "..") {
    return null;
  }
  return { owner, repo };
}

export function hasCompleteSettings() {
  const { owner, repo, token } = getSettings();
  return Boolean(owner && repo && token);
}
