# Ponte del Diavolo — work plan

The title's build order from here. Everything on screen is a first draft: the squares, bridges,
board, selectors, panels and layout all need substantial work. Squares and bridges come first,
since the game's look rests on them. Work in small visible steps, each checked at desktop and phone
size and shown to the user before the next.

This file is a working note for the build; drop it before the pull request.

## Where things stand (2026-12-01)

- **Rules** settled with the user and recorded in `games/ponte-del-diavolo/docs/rules-interpretations.md`:
    - boards of 8, 10 (default) or 12 squares;
    - unlimited tiles and bridges;
    - straight, diagonal and knight's-move bridges, which may share blocked water but never cross;
    - pie rule as a toggle, on by default, separate from First player;
    - a pass only when two tiles no longer fit;
    - ties go to islands, then bridges, then a draw.
- **Logic** (`games/ponte-del-diavolo`) done:
    - one action per tile, the first only where a second still fits;
    - BuildBridge, Pass and SwapColors;
    - forced passes recorded on the action before them;
    - 89 tests, including random playouts on every board with and without the pie rule.
- **UI** (`games/ponte-del-diavolo-ui`, copied from Hex), a first draft:
    - board view (tilt 0.75 or flat, quarter turn, far side, labels on all four sides);
    - tiles drawn as plain raised blocks;
    - bridges drawn as stone arches built from depth-sorted quads;
    - shadows on the water, a blue rim;
    - choosing a bridge's two ends, tap-off;
    - prompts, player cards, history, rules legend (?), end panel;
    - no animator.

## 1. Squares (tiles)

Model them on the real pieces: square tiles nearly filling their squares, with wood grain on the
published ones. The user's direction is stone land rising out of water.

- Settle the material and colours of light and dark (pale stone and Venetian red now; the
  published natural wood and red). Sample both from the box photo and rulebook art, then show
  three or four looks side by side.
- Thickness, bevel or rounded edges, and the gap between neighbouring tiles. Decide whether an
  island's four tiles should read as one piece of land or as separate tiles.
- Texture per tile (grain, speckle or chisel marks), seeded by tile id so it never jumps, with no
  clumps. Pre-render rich looks to bitmaps if drawing them live costs open or move time on phone
  stand-ins.
- Lighting from the viewer's fixed light, matching the bridges; a contact shade where a tile
  meets the water.
- Islands and sandbanks must read at a glance: test on a crowded board in both colours.
- The ghost tile under the pointer, and how it looks on touch, where there is no hover.

## 2. Bridges

They should read as arching stone.

- The arch's shape and height for each length (straight, diagonal, knight's move). Its feet on
  the tiles: where they rest, how far they overhang, and whether they sit on the tile's top or
  slot into it.
- Masonry: voussoir joints, deck paving, parapets or not, the stone's colour and texture.
- Bridges running towards the viewer read flat now. Find what makes their rise show (lighting,
  underside, shadow, parapet edges) in the tilted and the flat view.
- Shadows on the water and on tiles they pass over. Draw order against nearer tiles and other
  bridges in every quarter turn.
- Parallel knight's-move bridges sharing water: check that they never seem to touch.
- Performance: hundreds of small faces per board. Measure on phone stand-ins and merge or
  pre-render faces if needed.

## 3. Board, water and table

- Done (2026-12-02): lagoon water after Mexica's, standing WATER_LEVEL up the tiles, with
  grid lines; straight grey ashlar walls under masegno coping level with the tiles' tops; tiles
  a quarter thicker; a meniscus round each tile's foot. All pre-rendered by the /looks page.
- Done (2026-12-02): bridges arch higher, springing from the tiles' tops, so the tiles beside a
  diagonal's feet never meet them; each foot stands on a plinth over a lower stone course.
- Done (2026-12-02): the table is pale rosy plaster (#e8d0c3) after the box's Venetian walls,
  the panels warmed to #fff8f4 (user picked B of four, screens table-variants.png).
- Done (2026-12-02): coordinate labels on one side each to spare room, letters along the
  columns' end and numbers along the rows' end nearest you or on your left as the board turns;
  size 15, an even 8 units out from the board's outline on screen, with room below for the
  corner controls. Blocked water and squares a tile may not go moved to step 4.

## 4. Selectors and marks

- Choice marks: done — cyan over a dark band, brackets at a tile's corners while it may be
  chosen, a frame near its edge once it is; the other starts fade to 40%. Drawn over the bridges
  so none hides a mark.
- Placing: done — water a tile of yours may not go on, including under bridges, is hatched in
  slate laid on the water; open water is left plain, the ghost tile showing on hover.
- Bridges: done — brackets on the starts, then the chosen tile's frame and its ends' brackets; a
  faded bridge on hover only (on touch the bracketed ends say where a tap builds, Undo takes it
  back); every target's centre and inner points pick it in all views, beside bridges too.
- Last turn: done — its tiles or its bridge glow soft gold, each tile its own glow (user pick
  over the outline, 2026-12-03), from pictures pre-rendered on the /looks page (no filter);
  found from the actions the shown state has played, so history marks its own; a
  half-finished turn is not the last. The glow fades in (0.18 s) once the turn's last tile
  stands or its bridge has landed, while any "+N" still rises, on a timeline of its own so it
  adds no time (fading during the rise covered it too much). Simply there as the game opens or
  after Undo or history.
- Second tile: done — the turn's first tile carries the full cyan chosen frame while the second
  is placed; Undo walks back one tile at a time.
- Focus: done — a target focused from the keyboard carries a white line on a dark band, apart
  from the cyan choices and the amber last turn, and previews like a hover (ghost tile or
  bridge); a target taken away while focused lets go of its ring.

## 5. Panels and layout

- Prompts: done — every prompt fits one row down to 320 wide with its Swap or Pass button. The
  waiting line is brief and names sides by colour chip, as the shown state colours them: "Red
  placed E10 F10", "White bridged E10–F8", " · Red passed", "Red swapped to white". A turn
  that makes an island ends with the cards' island drawing (each tile traced in a fine dark line, user pick D) (two for two; screen readers hear
  ", an island"), except where a forced pass shares the line, which would wrap; points are left
  to the cards and the history panel, which keeps names. Prompts, legend
  and option text say white and red too.
- Player cards: done — one row under the name band: points large with their caption, then at
  the right an island (four of the side's tiles) and an arch, each with its count and no
  caption, the two tallies held 22px apart. Active card ringed orange, PLAYING / WINNER in the
  band.
- History: done (user pick C) — the banner's short words with names ("Bob placed J3 J4" and the
  island drawing, "Bob bridged F6–H6", "You swapped to white, taking the opening"), squares and
  islands kept on one line together; the real tile or bridge picture as the icon; what the
  turn gained as a green "+1" at the right (actions record `gained`, not the total); a forced
  pass on a quieter line of its own under the turn.
- **Done (user pick C):** the end panel's wording. The winner (or "Draw") over the counts that
  decided it: points, then islands and bridges while tied, drawn as the cards draw them, the
  deciding count in bold ("4–4 points · [island] 3–2"); two lines in the panel's 50px, so the
  board stays put. Every case fits at 320.
- **Done (2026-12-03, user ask):** the Quarter turn and Far side toggles replaced by Tak's turn
  anticlockwise and turn clockwise buttons (preference `turns`, quarter turns clockwise).
- **Done (user pick A, no change):** phone layout. The board fills the width at 390 and sits at
  the top of its room under the prompt, the toggle row and zoom bar at the bottom (they fit at
  320 with 13px between). Centring the board in its room (B) was turned down: the board would move
  when Firefox's toolbars change the height, and on a real phone (about 390x660) only ~40px is
  spare. The board holds still through the turn states and the end panel; the harness's 44px
  "Viewing history" bar (shared hotseat code, every title) is left as it is. Sheet:
  `tmp/ponte/screens/phone/phone-variants.png`.

## 6. Animation

Load the `game-ui-animation` skill and the new-game skill's animation lessons first.

- **Done (user picks, 2026-12-03): placing a tile.** The stone shows dimly under the water,
  breaks the surface and rises (0.5 s). The water film on its top dries from the middle out;
  a strong sheet with a bright lip runs down its near sides; foam spreads at its foot; one
  ripple of 0.4 s, a light crest over a darker trough, rounds out as it spreads (chosen over
  none, two, and 0.6 s). The sheet ends as the tile stands, and the move lands then (about
  0.51 s): the foam and ripple run on round it on a timeline of the animator's own, so the next
  tile can be placed while they spread (user ask). They stop when their tile goes (Undo,
  history) or the view turns, not when the table switches to the other player's view. Streams
  down the sides and a light sheet were turned down. The cyan frame on a turn's first tile was
  removed. Sheets:
  `tmp/ponte/screens/water6/`, `tmp/ponte/screens/marks/`; videos `tmp/ponte/water6-video/`.
- **Done: Undo** sinks the tile back in 0.18 s, the water closing over its top.
- **Done (user pick A, 2026-12-03): building a bridge.** It shows half a square up, fading in,
  and drops into place in 0.34 s, gathering speed, its shadow sliding in along the light and
  darkening; as it lands a ripple runs out round each of its tiles, on after the move lands.
  Undo lifts it off the same way in 0.18 s. Chosen over laying it course by course from both
  feet or from the end chosen first. The marks round its ends go as it is sent, and its glow
  waits for it to stand. Video `tmp/ponte/bridge-video/bridges.mp4`.
- **Done (user pick C, 2026-12-03): swap.** On the player cards each side's new colour sweeps
  across its old one in 0.45 s (0.18 s for Undo and history), the first card from the left and
  the second from the right; the name band and the island tally sweep together. PLAYING moves
  with the colours (it is drawn on the new band), and the orange ring fades across during the
  wipe, so the turn passes with the swap rather than after it. The header and prompt change as
  the move lands, as after every move. Chosen over a fade and a flip like a turned tile. Video
  `tmp/ponte/swap-video/swaps2.mp4`.
- **Done (2026-12-03): per-move work.** Closed-water hatching is one path, and the
  choice marks one band and one line per kind. Tiles and bridges keep their items while they stay
  put in the same view, and tap areas and tile bounds are kept per square and view
  (`board/squareMemo.ts`), so a move works out only the new piece's shapes. At 4x CPU on the
  phone stand-in (Scoring chances, median of 6) a placement's script time went 117 -> 99 ms and a
  bridge's 108 -> 91 ms; the board's shape work halved. Screenshots match. The rule queries need
  no incremental lookahead: over 2,699 positions of 20 random 12x12 games the slowest took 0.19 ms
  at desktop speed (`tmp/ponte/rulequeries.mjs`, `busy.mjs`, `pathperf.mjs`).
- **Done (2026-12-03): points.** What a move scores rises as a green "+N" (0.45 s)
  from the island's middle, or from 14 units above the bridge's crown (B, chosen over on the
  crown). A turn's first tile's "+N" runs on its own timeline so the second tile can follow at
  once; the turn's last move plays its "+N" with the move (tile lands at 0.70 s, bridge 0.65 s).
  Scenario **Scoring chances** (+1, +2, +3 each side); videos `tmp/ponte/gain-video/turns4.mp4`,
  `gains2.mp4`.
- **Done (2026-12-03): card count-up.** A move's points count up on its card over 0.45 s with
  the board's "+N", swelling 1.3x in the same green; the island and bridge counts change then, not
  on tap. Undo and history count back in 0.18 s without the swell.
- **Done (user pick B, 2026-12-03): passes.** After white passes, its card says PASSED and red's
  LAST TURN (in place of PLAYING) until the game ends, both fading in over 0.18 s; Undo puts
  PLAYING back. Chosen over PASSED alone and over also fading the passed card. Scenario **Last
  turns**; sheet `tmp/ponte/screens/pass/sheet.png`.
- Done (user pick E): **network points at the end.** Each scoring network's points stand in green
  on the island nearest its middle, fading in once the last move's +N has risen. Hovering, focusing
  or tapping a number lights that network in gold and fades every other piece to 0.4; a second tap
  or a tap off lets go, and Undo or the next position shown clears it. Chosen over glowing every
  network (A), fading what scores nothing (B), the numbers alone (C) and B with C (D). Sheet
  `tmp/ponte/screens/networks/sheet.png`.
- Never animate on refresh. Interrupts land when a view toggle changes, and history steps take
  the quick path.

## 7. Scenarios, specs and checks

- Harness scenarios (`add-harness-scenario` skill). `scripts/build-scenarios.mjs` is rewritten for
  Ponte (plays real turns), with **Scoring chances** (+1, +2, +3 for each side), **Last turns**,
  **Swap**, **Second tile** (also shows an island's touching rule), **Bridge directions** and
  **Parallel bridges**, **Small board end** (8 × 8, one tile fits but not two), **Large board end**
  (12 × 12, crowded, 90 tiles) and **Forced pass**, and the scenario-files spec; light passing is
  in Last turns and both end scenarios. Sheets `tmp/ponte/screens/scenarios/`; the bot positions
  come from `tmp/ponte/scenariosearch.mjs`.
- Done (2026-12-03, uncommitted): Hex's specs rewritten for Ponte. `src/lib/model/session.spec.ts` (staged
  bridge selection, tap-off, Undo) and the scenario-files spec run in vitest (34 tests); the
  Playwright specs (28 tests, port 5221) cover the table (`table.spec.ts`), motion without an
  offset `matrix()` for Firefox under CSS zoom, tilted and flat, the board's still pictures
  included (`motion.spec.ts`; Firefox 157 draws offset matrices in place, 140 ESR does not),
  Undo, another player's Undo,
  a swap's Undo and history steps through a game's end within 0.2 s, history jumps of more than
  four pieces shown at once (`undo-timing.spec.ts`), and hover, keyboard, Flat board, Turn and
  Coordinates mid-move, a view switch mid-move and opening at rest (`coexistence.spec.ts`).
  `tests/harness.ts` exposes `window.ponteSession`.
- Done (2026-12-03): the UI interaction and visual contract doc rewritten for Ponte.
- Done (2026-12-03): phone stand-ins (`perf.mjs`, 390 x 655 at DPR 3, two runs each). Opening
  Scoring chances: Chromium at 4x 0.61-0.65 s (one long task 250-290 ms), WebKit 0.40-0.41 s;
  Large board end (12 x 12, 90 tiles): Chromium 4x 0.69-0.71 s (long task ~320 ms), WebKit
  0.46-0.47 s. A turn's two tiles (E2, B8): 60-63 fps everywhere, worst frame 17-33 ms in
  Chromium; in WebKit one 57-76 ms frame 0.68 s into the second tile, as the turn passes.
  `pnpm run bundle` + `bundle-check.mjs` pass (285 assets, runtime loads).
- Done (2026-12-04): performance pass (`tmp/ponte/perf/`; the close comparisons rerun with each
  batch waiting for a quiet machine, `quietruns.sh`, results `perf/quiet.txt`). The cards' count
  cleared its swell with GSAP on every step, which reads the computed transform, a style pass of
  the whole page: it now clears only counts a swell touched (opening Large board end's long task
  at 4x about 338 -> 312 ms, matched A/B; no forced pass on Undo or history steps). The phone
  side-column rule targets `.side-column` instead of `div:has(+ .game-column)`: same layout, no
  measurable change in WebKit (landing medians 59 against 62 ms over 15 runs each). Measured and
  left: `holdTallest` deferred to its observer changed nothing (the next reader pays); the
  title's geometry at open is about 80 ms at 4x on the crowded board and each shape is worked out
  once; the legal-move check's cost is the engine rehydrating the state (shared). Open at 4x, as
  a production build (`vite build --minify false` + `vite preview`): the empty board (Swap) about
  0.48 s, the crowded 12 x 12 about 0.56 s; the dev server is about 0.2-0.3 s slower here, so
  judge open times on a build. WebKit's frame as a state lands (place, bridge, Undo) is about
  60 ms, spread over the page (`wkland.mjs`, medians of 8: the whole board -17 ms, everything
  but the board -26, tiles and bridges -5, action card -4, side column -5; hatching, glows,
  marks and board pictures nothing). WebKit probe (3x phone, medians of 3): empty harness
  +255 MB, Large board end +404 MB, peak +436 MB, board repaint 32 ms; no suspect (board
  pictures, pieces, card water and coping) stands out of the +-25 MB noise.

## 8. Finish

- Done (2026-12-03, user ask): the cover is Hans im Glück's box front (BoardGameGeek image
  202016, 2252 x 3212), lossy WebP 680 px high (477 x 680, 81 KB), source in `tmp/ponte/cover/`.
- Done (2026-12-03): registered in `config/config-games/src/games.json`.
- Readiness review (`game-pr-readiness` skill). r1 (2026-12-03, `tmp/ponte-readiness/r1/REPORT.md`):
  NOT READY, 13 violations. Fixed (uncommitted): the 10 casts; the cards' count-up now started by
  the move's timeline; PASSED and LAST TURN (with the turn ring) owned by `CardAnimator` (was
  `SwapAnimator`), fading in on the move's timeline; the network points owned by `BoardAnimator`,
  each label fading in as the last "+N" fades out. Waits measured (`tmp/ponte/timing/waits.spec.ts`):
  unchanged but a pass, 0.02 -> 0.18 s. New scenario **Scoring end** (8 x 8, Bob's last turn
  scores). Videos `tmp/ponte/anim-fix/anim-fixes.mp4`.
- Ask the user about permission from Hans im Glück and Martin Ebel before any PR or deploy.
