# Foodlog – Technical guidelines

Part of the Foodlog project docs — see `CLAUDE.md` for the working rules
and the section map (section numbers are the same across all files).

## 12. Technical guidelines

- Plain HTML/CSS/JavaScript, no framework, no build tool; ES modules
  (Section 6); Leaflet as the only library (Section 4.1)
- Data access exclusively via the GitHub REST API on the data repo
  (`{owner}`/`{repo}` from the runtime settings, never hardcoded):
  - read: `GET /repos/{owner}/{repo}/contents/foodlog.json` (if 404:
    `GET /repos/{owner}/{repo}` to tell "no file yet" from "no repo")
  - write: `PUT /repos/{owner}/{repo}/contents/foodlog.json` (content
    base64-encoded UTF-8, with the current `sha`)
  - user: `GET /user`; history: `GET …/commits?path=foodlog.json`,
    `GET …/contents/foodlog.json?ref=<sha>`
  - files over 1 MB: `GET …/git/blobs/{sha}` (Section 10.5)
  - no `X-GitHub-Api-Version` header: GitHub doesn't allow it in CORS
    preflights, so browsers would block the request
- Nominatim only through `geo.js` (rate limit, cache — Section 9.6);
  OSM tiles only through Leaflet's tile layer; the device position only
  through `location.js` (Geolocation API, needs HTTPS — GitHub Pages is)
- `localStorage` keys: `foodlog_owner`, `foodlog_repo`, `foodlog_token`,
  `foodlog_private_owner`, `foodlog_private_repo`, `foodlog_locate_area`,
  `foodlog_show_archived`, `foodlog_theme`
- Local testing: `python3 -m http.server` in the project folder (ES
  modules don't load from `file://`)
- **How Claude Code checks changes here**: see the `test-js` skill
  (`.claude/skills/test-js/SKILL.md`). Anything in a real browser → ask
  the user to test (Section 2.4)
