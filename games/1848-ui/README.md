# 1848: Australia UI

`@tabletop/1848-ui` is the Svelte Game Client for 1848: Australia (GMT 2021). It uses the logic in
`@tabletop/1848` and the shared 18xx table from `@tabletop/18xx-ui`. The map is the boardless
presentation: the colonies print in the board's grounds (South Australia pale yellow, New South
Wales grey-green, Queensland and Victoria tan), their borders, the breaks of gauge, drawn heavy.
The board view fits the stock market above the map, with the Bank of England's loan track as its
own row, the depot east of the coast and the Bank of England's charter in the sea north of it.

`pnpm --filter @tabletop/1848-ui dev` serves the standalone harness on port 4262. Its scenarios are
written by `scripts/scenarios.build.spec.ts` from the logic package's seeded bot:
`pnpm exec vitest run --config scripts/vitest.config.ts`, after building `@tabletop/1848`.

The company logos in `src/lib/images/logos` are simple flat discs drawn for this package after the
board's tokens, in the charters' colours; the Bank of England's token, which marks the stations it
takes from companies in receivership, is a neutral bank front. The cover is Arthur Streeton's _The
Railway Station, Redfern_ (1893, public domain) under new lettering, rendered by
`tools/cover-art/render-18xx-covers.mjs`.
