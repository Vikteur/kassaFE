# Kassa Nova — PWA

Offline-first point-of-sale front end for Vespardennes. Angular 21 (standalone,
signals, zoneless), Angular Material for the overlays, self-hosted fonts, no
runtime dependency on any third-party host. The API lives in
[kassaBE](https://github.com/Vikteur/kassaBE).

## Running locally

```bash
npm install
npm start          # http://localhost:4200, /api proxied to localhost:8080
```

Start the backend first (see kassaBE), or run the whole stack with Docker from
`kassaBE/deploy`.

```bash
npm run build      # production bundle in dist/kassa-fe/browser
npm test           # Vitest in jsdom
```

### `npm test` reports "No test files found"

Only on this machine, and only because of the folder name. The Angular unit-test
builder hands Vitest **absolute** include patterns, and Vitest's glob engine
reads the parentheses in `…/New folder (2)/…` as pattern syntax, so it matches
nothing — the builder finds the specs (`ng test --list-tests` lists them) but the
runner then refuses them.

Any path without parentheses works, so pick one of:

```bash
# map the parent folder to a drive letter, then run from there
subst K: "C:\Users\vvansteenwegh\Documents\New folder (2)"
cd /k/kassaFE && npm test
```

or rename the parent folder to something like `kassa`. CI is unaffected — the
runner checks out to `/home/runner/work/kassaFE/kassaFE`.

## How offline works

The register never waits on the network.

- **Local first.** The app boots from IndexedDB and renders before any request
  finishes. `localStorage` holds only the small preferences (device id, selected
  employee, last sync time, basket in progress); the catalogue, the sales and
  the queue are far too big for its 5 MB string budget, and a synchronous write
  on the checkout path would stall the till.
- **Every mutation is queued.** Completing a sale writes the sale to IndexedDB,
  lowers stock locally, and appends to an outbox — then returns. Inventory edits
  do the same.
- **The queue drains in order.** Consecutive sales go up as one request; an
  article always reaches the server before a sale that cites it.
- **Sales are idempotent.** The id is generated here, so re-uploading a batch
  after a dropped connection is harmless.
- **Conflicts have a defined winner.** An inventory edit carries the version it
  read. A `409` means another till got there first, so this device adopts the
  server's row and says so, rather than overwriting someone else's work.
- **Offline history is honest.** With the server unreachable, Historiek
  aggregates this device's own sales and shows a banner saying exactly that,
  instead of presenting them as the shop's totals.
- **The CSV export is built on the device**, so it works with the network down.

Reconnecting is picked up from the `online` event, a tab becoming visible, and a
one-minute poll. There is deliberately no Background Sync registration: the ngsw
service worker does not surface that event and the drain logic lives in the page,
so registering it would only look like it worked.

The status pill in the header shows `Offline` or `n niet gesynchroniseerd`, and
tapping it forces a sync attempt.

## Layout

```
src/app/
  core/
    api/        typed HttpClient wrapper
    db/         IndexedDB wrapper, preferences
    reports/    server reports with an offline fallback
    store/      PosStore - catalogue, basket, checkout, inventory edits
    sync/       connectivity, outbox, sync loop
    ui/         icon, euro pipe, toast, viewport
    util/       money, periods, calendar, csv
  features/
    shell/      header, drawer, employee picker, sync status
    sale/       Verkoop: tiles, basket, payment flow
    inventory/  Inventaris: stock, articles, categories
    history/    Historiek: periods, calendar, table, export
```

## Design

Built from the Claude Design prototype (`Kassa Nova.dc.html`). The tokens in
`src/styles/_tokens.scss` are lifted from it verbatim — warm `#f4f3f0` canvas,
red-clay `oklch(0.55 0.16 28)` accent, Archivo. Angular Material supplies the
dialog, bottom sheet, menu and snackbar and is themed onto those tokens; the
tiles, basket and tables are hand-built to match the design.

Icons are inline SVG rather than an icon font: the prototype used bare glyphs
like ✎ and ✕, which render as emoji on some platforms and not at all on others,
and a font would be one more file to fetch before the app looks right offline.
