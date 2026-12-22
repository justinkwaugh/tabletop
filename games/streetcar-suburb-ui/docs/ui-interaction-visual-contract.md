# Streetcar Suburb UI interaction visual contract

## Visual intents

- **The town.** Fifty-two lots, points up, in the designer's hourglass of rows 8, 7, 6, 5, 5, 6, 7 and 8, on a plate whose near sides show its thickness, its shadow cast on the table as two steps of the plate's shape. Two styles, a title preference: the **town** (the default), lawns edged by sidewalks with an asphalt street along every edge, a grass verge round the outer streets and a stone rim; and **discs and cubes**, the designer's set as played online, cream hexagons printed with a grey grid.
- **Houses.** One on every lot at the start. In the town each is a house of its colour, walls and roof alike, in one of three styles kept by the house's id: long side to the street with a porch, gable end to the street, or cross-gabled with a wing. Among discs and cubes, a disc of its colour. A house beside a building is settled and may not be taken: in the town it gains a hedge round three sides and a tree; among discs, the disc flips to show the designer's house mark in an ink that reads on its colour.
- **Buildings.** In the town, a shop with flats above in the building's colour, one storey a cube, an awning striped in its colour over the shop front, a stair hut on the roof from two storeys up. Among discs and cubes, a stack of cubes turned a little on the lot, each cube's top showing between it and the next. Seen straight down, the town's buildings are drawn a little from the front, so their storeys and their longer shadows still show their height.
- **Lines.** Each player's lines run along the streets in their company's colour, red for the first player and purple for the second, as a track bed with the line laid on it and faint ties, joined round at every corner. Among discs and cubes, a broad line of the colour edged darker.
- **Lay a line.** On the viewer's turn, with the first line of a turn to lay, a small cyan dot over a black ring sits on the middle of every street they may take; with one laid, the streets that meet it are drawn whole in cyan over a black band. A mouse or pen over a street shows the line laid there, faint. Tapping a street (or Enter or Space on it) lays the line: it runs along the street from the corner the player's lines already reach (0.32 s). A turn's prompt reads "Lay two lines and take a house", "Lay another line and take a house", "Lay two lines that meet", "Lay a second line from the first", and on the opening turn "Open with two lines that meet".
- **Take a house.** Every lot a house may be taken from is outlined inside its sidewalk in cyan over a black band; while lines are still to be laid, the outline is dotted and quieter, and the dots on the streets lead. A mouse or pen over a lot shows, faintly, every building that taking its house would raise. Tapping the lot takes the house: it rises off its lot and fades (0.38 s); each building it raises goes up from its foot with a little overshoot, one after another (0.34 s each, 0.09 s apart, from 0.18 s), and the houses beside each settle as it stands. The prompt reads "Take a house not beside a building", or "No street is free for you: take a house" when no street is.
- **Last turn.** The other player's last turn, read from the actions behind the state shown: its lines lit underneath in pale cream, and the lot it emptied outlined in cream dashes. While a player is partway through their own turn, the turn they are answering stays lit.
- **Player cards.** Each card's band carries a swatch of the player's line, their name and their total so far. Under it a score sheet: for each colour, headed by a small house, the houses taken, the cubes their lines reach, and the points; under that, their separate lines times the penalty. The card of the player to act, and the winner's, is raised and edged in their line's colour; the winner's carries a Winner badge.
- **The end.** The action panel names the winner and the totals ("42 to 37"), the best colour when the tie-break decided it, or "A draw".
- **Board views.** A view menu at the board's bottom right, opening upward; on a phone held sideways it heads the panel beside the board and opens down over it: switches for coordinates, straight down (seen from the near side of the table, tilted, by default), and discs and cubes. The menu stays open until a tap elsewhere or Escape. Each is a title preference. Coordinates: each row's letter left of its first lot, the column numbers above the far row and below the near one.
- **Rules reference.** A (?) chip in the header opens the goal, a turn, buildings and scoring, with the penalty in force.
- **Replay a turn.** A turn in the History panel is a button that replays its lines and its house on the board. Called games are listed, not replayed.
- **At rest.** Page loads, server syncs and view switches show the board as it is. Reduced motion shows every state at rest.

## Coexistence and precedence

- **Lots under what stands.** The lot outlines and the last turn's marks lie on the ground under every house and building, so a nearer one covers those behind it. Lines lie on the streets under the houses, which stand over the streets behind them in the tilted view.
- **Choices over everything.** The street dots and second-line marks, the pointer's faint line and the faint buildings are drawn above every house and building, and every street's and lot's tap target lies above them all: a lot's target reaches up over its house's roof, and while both streets and lots are offered, a street's target keeps to the street and the lot's to the lot's middle.
- **Choices and a step playing.** As the step they led to starts, the dots on the streets go at once, the lot outlines and second-line marks fade over 0.12 s, and taps on them do nothing until the new state lands (`updatingVisibleState`). The faint buildings hide while a step plays.
- **History View.** Nothing is offered; the last turn's marks follow the state shown.
- **Board views and a step in flight.** Coordinates, straight down and the style each redraw the board, so each lands a playing step at once (`moveInterrupter.interrupt()`). A view switch lands the step and drops the rest of its replay (`abandon()`).

## Shared visual state

- **Board pieces** (`BoardAnimator.houses`, `buildings`, `lines`, `laying`, `rising`).
    - _Meaning:_ the houses and buildings the board draws, the lines laid, the stretches being laid or taken up, and the buildings still going up, whose neighbours have not yet settled.
    - _Producer and consumers:_ produced by `BoardAnimator.present` from the step's `from` and `to` boards, diffed by id; read by `Board.svelte`.
    - _Lifetime and validity:_ writable deriveds of the state shown, set to it again when the step lands (`afterAnimations`) or on an error. A landing after a view switch leaves the board to the state now shown.
- **Hovered street or lot** (`Board.svelte` `hovered`).
    - _Effect:_ the faint line or the faint buildings. A touch never sets it.
- **Board view preferences** (`showCoordinates`, `topDownView`, `boardStyle`).
    - _Lifetime and validity:_ per viewer, kept across games, unaffected by history.
- **Decoded images** (`board/decodedImages.svelte.ts`).
    - _Meaning:_ the town's ground and its looks' sheet for the view on show, decoded before the town's houses and buildings draw; the other view's follow at low priority.

## Render ownership

- **Town pieces.** Each house and building is a window on the sheet for its view (`LookImage.svelte`, `board/pieceLooks.ts`), pre-rendered by `pnpm run render-looks` from the ray-traced models in `board/art/town.ts` (boxes, gabled roofs and spheres, `board/art/raytrace.ts`): lit by a sun fixed to the screen from the left and the near side, with the shadows each casts on the ground and the darkening where it meets the ground carried in the look.
- **Town ground.** One picture for each view (`board/lookUrls.ts`), painted by `board/art/town.ts` `drawGround`; the plate's near sides are shaded paths.
- **Discs and cubes.** Drawn live from `board/shapes.ts`: each disc a top and a side band, each cube its faces facing the viewer shaded by the same light; shadows are offset shapes.
- **Motion.** Owned by `BoardAnimator`, on the step's timeline; every moving node goes through a pose (`svgPose.ts`) that writes `translate()` and `scale()`, never `matrix()`, and a building rises by stretching from its foot. A line being laid is redrawn from its corner by a progress object's setter. Steps without an action finish within 0.18 s: lines lay or lift, houses drop back or lift away, buildings rise or sink, all at once.
- **Marks.** The street dots are one group over the whole board (`BoardAnimator.markSet`), hidden at once rather than faded, since a phone would draw a fading group offscreen at the board's size; each lot outline and second-line mark (`BoardAnimator.mark`) fades on its own.

## Regression checklist

| Check                                                                                   | Verified                                      |
| --------------------------------------------------------------------------------------- | --------------------------------------------- |
| The opening turn lays two lines and offers no house; Undo takes back one line at a time | `tests/table.spec.ts`, `session.spec.ts`      |
| A second line is offered only where it meets the first                                  | `session.spec.ts`                             |
| Taking a house raises every building it should; the preview raises nothing              | `tests/table.spec.ts`, `session.spec.ts`      |
| A line with nowhere to go on ends the turn's lines                                      | `tests/table.spec.ts`                         |
| Taking the last free house ends the game and names the winner                           | `tests/table.spec.ts`                         |
| A tap on the middle of a street or a lot reaches it                                     | `tests/table.spec.ts`                         |
| Both styles in both views draw                                                          | `tests/table.spec.ts`, `looks.spec.ts`        |
| No `matrix()` with an offset, every node back at rest, in both styles and views         | `tests/motion.spec.ts`                        |
| Steps without an action within 0.2 s                                                    | `tests/undo-timing.spec.ts`                   |
| Taps ignored while a step plays                                                         | `session.spec.ts`                             |
| History entries gather a turn; the banner's text reads briefly                          | `historyEntries.spec.ts`, `entryText.spec.ts` |
| Houses settle as the building beside them stands                                        | manual                                        |
| Pieces and marks look right on phones                                                   | manual                                        |
