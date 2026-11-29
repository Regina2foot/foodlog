# Foodlog – Manual setup steps

Part of the Foodlog project docs — see `CLAUDE.md` for the working rules
and the section map (section numbers are the same across all files).

## 7. Manual setup steps (I do these myself on github.com beforehand, not Claude Code)

- [x] Create the public repo for the app code (`foodlog`)
- [x] Enable GitHub Pages on the app repo (Settings → Pages → Source: main
      branch, folder: / (root))
- [x] Create the private repo for the data (`foodlog-data`) — owned by the
      account used to actually use the app, not the development-only
      account (see Section 5)
- [x] In the data repo, create a file `ratings.json` with content `[]`
      (no longer needed: the app creates `foodlog.json` itself on the
      first save, Section 8)
- [x] Generate a fine-grained PAT: Repository access limited to
      `foodlog-data`, Permissions → Contents: Read and write. Saved
      securely (not in this repo, not shared with Claude Code)
- [x] (Phase 2, Section 10.1, done 2026-11) Create a free GitHub organization; transfer
      `foodlog-data` into it; set the members' base permission to "No
      permission"; create a private repo `foodlog-private-<you>` in it
      (empty is fine — the app creates the file); create a new
      fine-grained token for the organization limited to those two repos
      (Contents: read and write) and approve it if asked
- [ ] (Phase 2) Per friend: invite them to the organization, give them
      write access to `foodlog-data`, create `foodlog-private-<friend>`
      with access only for them; they create their own token the same way
- [x] **Transfer the existing Google Maps list**: superseded — this is now
      a permanent in-app feature (Settings → Import), not a one-off
      script. See Section 9.11.

**Note for Claude Code**: this checklist is for me to work through
directly on github.com — you don't do any of it, and you don't need the
final results reported back to you either (the actual repo names, my
GitHub username, or the token). You only need to know that these things
exist and how the app should use them at runtime (Sections 3, 8, 9).

