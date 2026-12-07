# Images

`cover.webp` is the catalog title image: 482 × 680, lossy WebP, shown at 150 px and 340 px high,
in the style of John Bohrer's other titles here (Prairie Railroads, Preußische Ostbahn, South
African Railroads): a cream title band with "Wabash / Cannonball" in Alegreya Bold and a muted line
in Libre Baskerville under it, a navy rule, and below it the board. It holds no supplied or
publisher art. The board is the table's own: `scripts/render-cover.mjs` opens the harness's "Game
end track built" scenario, hides the map key, and photographs the east of the map at four times its
size. The two fonts are Prairie Railroads' files; this table bundles neither.

To redraw it, start the harness on the Playwright specs' port (`pnpm dev --port 4265` in this
package), then run, from the repository root:

    node games/wabash-cannonball-ui/scripts/render-cover.mjs
