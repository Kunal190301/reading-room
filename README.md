# The Reading Room

A candle-lit 3D private library that runs in your browser. Walk between oak bookcases, take a book off the shelf and turn it in your hands, write in the margins, keep a journal by fountain pen, and follow the ideas that connect your books across a celestial globe.

**Live demo:** https://reading-room-kunal190301.vercel.app

Built with plain HTML, CSS and JavaScript plus [three.js](https://threejs.org/), loaded from a CDN. There's no build step, no backend, no account and no API keys. Everything you do is saved in your own browser.

---

## Features

### A library you can walk around
- First-person 3D room: wood-panelled walls, Gothic windows with shafts of afternoon sun, a crackling fireplace, flickering candles and lamps, and dust drifting in the light.
- All textures are procedurally generated in code, so the repo has no image assets.
- **W A S D** to walk, mouse to look, **Esc** for the menu.

### Books where they belong
- **Read** books sit on their genre shelves in the grand bookcase, under a "Volumes Read" plaque.
- **Currently reading** books lie open on the reading table, with a ribbon marking your progress.
- **Unread** books wait in the Yet-to-be-Read cabinet.
- Each book's thickness follows its real page count, and shelves that aren't full get ornaments instead of gaps.
- Real cover art, page counts and first-publication years are fetched automatically from the free [Open Library](https://openlibrary.org/developers/api) API.

### Take a book out
Click any spine to take the book out and open it into a two-page spread:
- Drag to turn the book in your hands.
- Give it 1–5 stars.
- Record the year you finished it, or the page you're on.
- Write marginalia: thoughts, a favourite line, who lent it to you.
- Move it between shelf, table and cabinet, or remove it from the library.

### The Journal
A leather notebook on the writing desk. Whatever you type is written onto the page by a fountain pen, one inked letter at a time, in a flowing cursive hand.

### The Reading Timeline
A cork board on the wall that lays your reading out in time. Finished books are pinned under the year you read them and joined by a red thread, followed by what's on the table now and what's still waiting.

### The Knowledge Globe
A celestial globe where ideas are gold stars and books are leather beads, with arcs wherever a book carries an idea. Follow the arcs book → idea → book to see how your reading connects (for example, *Frankenstein* → "Playing God" → *Brave New World*). You can add your own connections from inside the room.

### Find, add and keep track
- **Find a book** (or press **/**): search by title, author or genre, and walk straight to it.
- **Add a book**: pick a genre or create a new one, and choose where it goes.
- **The ledger**: totals and statistics for your library.
- **Export / Import ledger**: back up your whole library, notes and journal as a JSON file, and restore it in another browser or device.
- **Music (optional)**: a soft looping background track, toggled from the menu.

---

## Run it locally

You need any static file server; opening `index.html` directly won't work because ES modules need `http://`.

```bash
git clone https://github.com/Kunal190301/reading-room.git
cd reading-room
python -m http.server 8417      # or: npx serve .
```

Then open http://localhost:8417. On Windows you can double-click `start.bat` instead.

## Deploy your own copy

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/Kunal190301/reading-room)

Or import the repo at [vercel.com/new](https://vercel.com/new) with no build command and output directory `.`. GitHub Pages and Netlify work just as well, since it's a static site.

## Make it your own

| What | Where |
| --- | --- |
| Starting books | `data/books.js`: `status` is `read`, `reading` or `unread` |
| Genres | `window.GENRES` in `data/books.js` |
| Ideas on the globe | `data/ideas.js`: a book's id is its title in lower-case-with-dashes |
| Music | put an MP3 you have the rights to at `assets/music/theme.mp3` |

The shipped catalogue is a sample of well-known classics. Edits made inside the room override it and are kept in your browser.

## Privacy

Your library, ratings, notes and journal live only in your browser's `localStorage`. Nothing is sent to any server apart from book title and author lookups to Open Library for covers. Clearing site data erases your library, so use **Export ledger** to keep a backup.

## Project structure

```
index.html        page shell, menus and panels
css/room.css      room UI, parchment panels
css/features.css  journal, timeline and globe styles
js/room.js        3D scene, bookcases, books, movement, state
js/journal.js     the fountain-pen journal
js/board.js       the reading timeline
js/globe.js       the knowledge globe
data/books.js     sample books and genres
data/ideas.js     sample ideas linking the books
```

## Contributing

Issues and pull requests are welcome. Keep it dependency-free and build-free.

## License

[MIT](LICENSE) © 2026 Kunal190301
