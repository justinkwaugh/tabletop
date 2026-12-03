# Wabash Cannonball UI

`@tabletop/wabash-cannonball-ui` is the Svelte Game Client for Wabash Cannonball. It consumes the title logic from `@tabletop/wabash-cannonball`.

The table is drawn in code in the look of a stock certificate: bank-note green and cream, certificate frames, an engraved wave border round the map, and a drawn share certificate for the railroad on the block in each auction. There is no scanned or raster art.

## Development

Run `pnpm dev` in this package for the single-game dev harness. The [UI interaction visual contract](docs/ui-interaction-visual-contract.md) records the table's interaction intents and its look. Fonts are Playfair Display, Old Standard TT and Roboto Condensed, self-hosted as WOFF2 under the SIL Open Font License; each family's licence sits beside it in `src/lib/fonts/`.
