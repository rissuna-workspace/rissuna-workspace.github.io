# RISSUNA WORKSPACE

A personal budgeting, planning and project workspace for iPhone and Mac. It is an installable
Progressive Web App (PWA) built with plain HTML, CSS and JavaScript modules. It has **no runtime
dependencies, no build step, no server database and no cloud account**.

## Run locally

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080. Any static file server works.

## Install
- **iPhone:** open the hosted URL in Safari → Share → *Add to Home Screen*.
- **Mac:** Safari → File → *Add to Dock* (or the install icon in Chrome).

Installing needs the app served over **HTTPS** (for example GitHub Pages, Netlify or Cloudflare Pages).
`localhost` also works for testing on the same computer.

## Structure
| File | Purpose |
|---|---|
| `index.html` | App shell (layout for both iPhone and Mac) |
| `css/app.css` | Visual system: glass, ring, iPhone/Mac layouts, print (PDF) |
| `js/app.js` | Bootstrap, navigation, summary, keyboard shortcuts |
| `js/store.js` | Local storage, autosave, undo/redo, project operations, IndexedDB for wallpapers |
| `js/calc.js` | Pure calculations, CSV/TSV parsing (unit tested) |
| `js/sheet.js` | Spreadsheet grid (Mac) and expandable cards (iPhone), clipboard, selection |
| `js/projects.js` | Project list: search, create, rename, duplicate, delete, reorder |
| `js/appearance.js` | Appearance Studio and theme application |
| `js/ring.js` / `js/logo.js` | Holographic progress ring and orbital logo (SVG) |
| `js/exporter.js` | CSV, PDF (print → Save as PDF), backup and restore |
| `js/drag.js` | Touch and mouse drag-to-reorder |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline support and installation |

## Figures
- **Row total** = quantity × unit price. A blank quantity counts as 1, and a row with no unit price is a plain task.
- **Total estimated cost** = the sum of all items.
- **Grand total** = the sum of completed (ticked) items.
- **Remaining budget** = target budget − estimated cost. It is only shown when a budget is set.
- **Ring modes**
  - *Tasks*: completed ÷ items.
  - *Budget*: grand total ÷ budget. The ring turns red when over budget.
  - *Savings*: saved ÷ goal.

## Tests
```bash
node --test tests/calc.test.mjs          # calculations
node tests/e2e.cjs http://localhost:8080/ # full browser test, Mac + iPhone layouts (needs Playwright)
```

## Privacy & security
- **Your data stays on your device.** The hosted site only serves the app's code. Your projects never leave your device.
- **Passcode and encryption at rest** (More → Privacy & security). Projects, preferences and wallpaper photos are encrypted
  with AES-256-GCM, using a key derived from your passcode with PBKDF2-SHA256 (310,000 iterations). The key is held only in memory
  while the app is unlocked. Auto-lock can be set from "every time I leave" up to 1 hour.
  A forgotten passcode cannot be recovered, so keep an encrypted backup.
- **Backups are always encrypted** with a passphrase you choose (a `.rissuna.json` file).
- **Not indexed:** `noindex` meta, `robots.txt` and no referrer, so the site only reaches people you send the link to.
  Host it from a private repository at an address that is hard to guess.

## Cross-device sync (investigation, not implemented yet)
Data currently lives on each device: `localStorage` for data and IndexedDB for wallpapers.
Lightweight options, from simplest to most automatic:
1. **Backup file via iCloud Drive (works today):** More → Back up on one device, then Restore on the other.
2. **iCloud Drive folder sync:** not possible from a PWA, because iOS Safari has no persistent file-system access.
3. **Small serverless sync endpoint** (for example Cloudflare Workers + KV or a single JSON blob store):
   push and pull the state JSON with a passphrase, end-to-end encrypted using WebCrypto. This means about
   100 lines of code, no database server and pennies a month or less.
4. **CloudKit JS** (Apple's iCloud database for web apps): native-feeling Apple sync, but it needs an
   Apple Developer account and more setup.

Recommendation: option 3 with client-side encryption. It is lightweight, private, and works the same on iPhone and Mac.
