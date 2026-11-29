---
name: test-js
description: How to check Foodlog code changes on this machine (no Node, no browser) — syntax checks and logic tests with JavaScriptCore's jsc shell, id/export consistency checks, and visual mock-ups with qlmanage. Use after changing any JS/HTML/CSS, before committing.
---

# Checking Foodlog changes without Node or a browser

This machine has no Node and no browser for Claude Code. Use these tools;
anything that needs a real browser → ask the user to test (CLAUDE.md 2.4).

## 1. JavaScriptCore shell

```
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
```

- **Strip ES module syntax** first (jsc runs plain scripts), e.g. into the
  scratchpad:
  `perl -0pe 's/^import \{[^}]*\} from "[^"]*";//gms; s/^export (default )?//gm' js/data.js > $SCRATCH/data.js`
- **Syntax check** every changed module: `checkSyntax("file.js")` in jsc.
- **Logic tests**: concatenate the stripped modules a function needs (in
  dependency order) plus a small test script using `print(...)`; async code
  works. When `files.js` follows `data.js`, comment out its duplicate
  `const isPlainObject`.
- jsc lacks `URL`, `URLSearchParams`, `fetch`, `TextEncoder`/`TextDecoder`,
  `btoa`/`atob` — add tiny stand-ins, or fake `searchPlaces` for geo code.
- Tests use only obviously fake data (CLAUDE.md 3.1) — never real ratings.

## 2. Consistency checks

- Every `getElementById("…")` id exists **exactly once** in `index.html`.
- Every imported name is exported by its module (including `export { … }`
  lists at the end of a file).

## 3. Visual mock-ups

Write a small HTML file in the scratchpad that links the real
`css/style.css` (absolute path) and copies the relevant markup, with
`<meta charset="utf-8">` (otherwise ✓/★ break), then
`qlmanage -t -s 800 -o $SCRATCH mockup.html` and look at the PNG. It only
renders the top of long pages — make one mock-up per area. For the colour
schemes set `data-theme` on `<html>`.

## 4. Live Nominatim checks (rarely)

Only with public landmark addresses/places, a few requests, ≥1.5 s apart,
with a generic User-Agent (no personal details).

## Shell notes (macOS)

No `timeout` command; zsh doesn't word-split `$var`. Use the session's
scratchpad directory for all temporary files.
