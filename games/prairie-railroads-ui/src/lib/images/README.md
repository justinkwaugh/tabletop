# Images

`cover.webp` is the catalog title image: 482 × 680, lossy WebP, shown at 150 px and 340 px high,
in the style of John Bohrer's other titles here (Preußische Ostbahn, South African Railroads, Ride
the Rails): a cream title band with "Prairie / Railroads" in Alegreya Bold and a muted line in Libre
Baskerville under it, a navy rule, and below it the board. It holds no supplied or publisher art.
The board is the table's own: `scripts/render-cover.mjs` opens the harness's "Game end" scenario on
the atlas look and photographs eastern Kansas at four times its size. The fonts are the files the
table loads. The script composes the two in Playwright's Chromium and encodes the result as WebP.

To redraw it, start the harness on the Playwright specs' port (`pnpm dev --port 5212` in this
package), then run, from the repository root:

    node games/prairie-railroads-ui/scripts/render-cover.mjs
