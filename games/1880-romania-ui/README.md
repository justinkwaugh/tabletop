# 1880 Romania UI

`@tabletop/1880-romania-ui` is the Svelte Game Client for 1880 Romania. It uses the logic in
`@tabletop/1880-romania` and the shared 18xx table from `@tabletop/18xx-ui`, including the
1880-family panels it shares with 1880: China (investor choice and merger, the forced train
exchange, the operating order list). The map is the boardless presentation: companies in their
charter colors with the rulebook's abbreviations, foreign investors as numbered flag tokens,
medium cities as a town within a city, the pre-1919 border as a yellow dashed line and the Danube
harbors with their anchors. The market stands above the map on every board, the depot and
operating order list beside it; the two-player boards place them in the room their smaller maps
leave (§XI).

The privates' powers (P1's closure, P5's tender, P6's building rights, P4's +10 token) are offered
under Use privates and on the private cards. Starting a company asks its director's certificate
size, its par, then its row and building rights.

`pnpm --filter @tabletop/1880-romania-ui dev` serves the standalone harness on port 4260.

The cover is rendered by `tools/cover-art/render-18xx-covers.mjs`, after Ludwig Rohbock's
steel engraving of Bran Castle in the Törzburg pass, 1864 (public domain), printed as a moonlit
night with a train drawn along the valley.
