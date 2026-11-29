---
name: release
description: Finishing a Foodlog step — commit, keep the docs in step, bump APP_VERSION and ask before pushing. Use when a feature/fix is done, or when the user says "commit" or "push".
---

# Finishing a step (commit → ask → push)

1. **Docs in the same commit**: if behaviour changed, update its
   description in `docs/` (features → `docs/features.md`, schema →
   `docs/data-model.md`, Phase 2 → `docs/phase2.md`, decisions/ideas →
   `docs/decisions.md`, APIs/keys → `docs/technical.md`) and the module
   list in `CLAUDE.md` if a file was added. The docs describe the app as
   it is. User-facing changes may also need `README.md`. New details go
   into `docs/`, not `CLAUDE.md` — it stays under ~200 lines (see its
   "Keep this structure" rule).
   **Status**: when a milestone or larger step is done, tick it in the
   milestone list (e.g. Section 10.6) and update the status line at the
   end of `CLAUDE.md`, so a new session knows what comes next.
2. **Checks**: run the `test-js` skill's checks for what changed.
3. **APP_VERSION**: before every push that changes app code (anything
   the browser loads: `js/`, `css/`, `index.html`, icons, manifest), bump
   the exact line `const APP_VERSION = "…";` in `js/app.js` — format
   `YYYY-MM-DD` + a letter (`2026-11-29l` → `2026-11-29m`; new day → `a`).
   It's how a device shows it runs a cached older `app.js`, and the
   update banner relies on that exact line. Docs-only changes don't need it.
4. **Commit** with a technical message only — no real restaurant names,
   ratings, comments, repo/org names, usernames or tokens (CLAUDE.md 3.2).
   No half-finished states.
5. **Ask before pushing — every single time**, no exceptions (CLAUDE.md
   2.3). Commits can stay local until the user says yes.
6. After the push: tell the user the version, that it's live in a minute
   or two (↻ → Update now), and what to test in the browser (2.4).
