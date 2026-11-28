# AGENTS.md

Notes for AI coding agents (Claude Code, Codex, Cursor, Copilot and others) working on this repo. Humans should start with [README.md](README.md).

## What this is

A 3D private library that runs entirely in the browser. It's a static site: plain HTML, CSS and ES-module JavaScript, with three.js loaded from a CDN via an import map in `index.html`.

- No build step, no bundler, no `package.json`, no backend, no API keys.
- All user data lives in the browser's `localStorage`.
- The only network calls are to the CDN (three.js, Google Fonts) and to Open Library for book covers.

Keep it that way unless the user explicitly asks otherwise. Don't add a framework, a build step or a server to make a small change.

## Run it

```bash
python -m http.server 8417   # or: npx serve .
```

Open http://localhost:8417. Opening `index.html` as a file won't work, because ES modules need `http://`.

There are no tests. To check a change, load the page, watch the browser console, and walk around the room.

## Files

| File | What it does |
| --- | --- |
| `index.html` | Page shell, import map, menu, search, add-book, ledger and open-book panels |
| `css/room.css` | Parchment panels, menu, HUD |
| `css/features.css` | Journal, reading timeline, knowledge globe overlays |
| `js/room.js` | Everything else: state and saving, the scene, procedural textures, bookcases, book meshes, furniture, Open Library covers, interaction, menus, music, movement, main loop |
| `js/journal.js` | The fountain-pen journal (`initJournal`) |
| `js/board.js` | The reading timeline cork board |
| `js/globe.js` | The knowledge globe, a three.js scene with OrbitControls |
| `data/books.js` | `window.GENRES` and `window.SEED_BOOKS`: the sample catalogue |
| `data/ideas.js` | `window.SEED_IDEAS`: ideas and the books that carry them |

`js/room.js` is long. Search for its `// ---------- section ----` comment headers to find your way around.

## Data model

A book in `state.books`:

```js
{ id, title, author, genre, status, notes, rating, finished, page, upNext,
  coverId?, pages?, year?, startedOn?, finishedOn? }
```

- `status` is `"read"` (genre shelves), `"reading"` (the table) or `"unread"` (the cabinet).
- `genre` must match an `id` in `window.GENRES`.
- `id` is `slug(title)`: lower-case, with every run of non-alphanumeric characters turned into `-`. So "Thinking, Fast and Slow" becomes `thinking-fast-and-slow`.
- An idea's `books` map in `data/ideas.js` is keyed by those ids. If an id doesn't match, the link silently doesn't appear on the globe.

State is saved under one `localStorage` key, the `STORE` constant in `js/room.js`. The seed files are only read when nothing is saved yet. After you change `data/books.js` or `data/ideas.js`, run this in the browser console to see the new seed:

```js
readingRoom.reset()
```

## Common customisations

- **Different books:** edit `SEED_BOOKS` in `data/books.js`, then update `data/ideas.js` so every id it references still exists.
- **New genre:** add `{ id, name }` to `window.GENRES`. The grand bookcase lays out shelves from this list.
- **Music:** put an MP3 at `assets/music/theme.mp3`. If it's missing the room stays silent. Don't commit copyrighted audio; `.gitignore` already excludes MP3s.
- **Look and feel:** colours and wood, wall and leather textures are generated in the procedural textures section of `js/room.js`. Panel styling is in the CSS files.
- **Pinned three.js:** the import map pins `three@0.160.0`. If you upgrade it, check the addon import paths in `js/globe.js` and `js/room.js`.

## Rules

- Never add API keys, tokens or personal data to the repo. The app must keep running entirely in the visitor's browser.
- Don't break the export/import ledger format without migrating old saves in the state loader in `js/room.js`.
- Escape anything user-typed before putting it into `innerHTML`. The files already have an `esc()` helper.
- Keep the zero-dependency, no-build setup, so the site can still deploy as static files on Vercel, Netlify or GitHub Pages.
