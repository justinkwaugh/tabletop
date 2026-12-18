# Amazons UI interaction visual contract

## Visual intents

- **Choose an amazon.** On the viewer's turn, each of their amazons that can move stands in a cyan ring over a dark band on the board. Tapping one (or Enter or Space on its square) chooses her: her ring fills with a cyan wash and every square she can reach as a queen shows a cyan dot. Tapping her again, or anything on the board that cannot be chosen, lets her go; tapping another of the viewer's amazons switches to her. The prompt reads "Choose an amazon to move", then "Move the amazon on D1 like a queen".
- **Facing.** Each amazon is an archer drawing her bow, and faces the way she last moved or shot, as the game state keeps it (`Amazon.facing`); at the start she faces into the board. Before she moves or shoots she turns to face that way an eighth of a turn at a time, the shorter way round, 0.045 s a step, and only then sets off or lets the arrow go. Steps without an action turn her at once.
- **Move her.** Tapping a dot moves her there. A mouse or pen over a dot shows a faint amazon on that square, facing the way she would move. The amazon lifts a little (grows a little in the flat view), glides along her line and settles with a dip, 0.26 s plus 0.035 s a square, at most 0.56 s.
- **Shoot.** After a move, the prompt reads "Shoot an arrow from G7", and every square the amazon can reach shows an amber four-pointed star. A mouse or pen over one shows a faint arrow standing there. Tapping it shoots: the amazon rocks back, a stone arrow leaves her crown, flies an arc as high as the shot is long, turning to follow it, and buries its point in the square; it shudders as it strikes and a puff of dust spreads and fades. As it strikes, the square's flagstone breaks into a crater: rings stepping down from just inside its joints to the slot the point went into, split by radial cracks that crowd away from the shooter, so a blocked square reads as one however its arrow leans over its neighbours. The arrow stands in the crater's floor. Arrows lean back towards the square they were shot from.
- **No first shot.** Under that option, White's opening move ends the turn with no shot.
- **Swap.** On Black's first turn under the pie rule, the prompt reads "Choose an amazon to move, or [Swap] to play White". The board's choices stay live beside the button.
- **Last turn.** The squares the latest move left and reached carry an amber wash and edge, read from the actions that led to the state shown.
- **Territory.** A region is the squares joined by a king's step, arrows aside. A region only one side's amazons stand in is sealed: its empty squares carry a pale wash for White, a dark one for Black, each kept to its own stone inside the joints. The player cards count each side's sealed squares and the amazons still free to move. Once no region holds both sides, the action panel adds "Sealed · White 46 – 36 Black".
- **Room badges.** Once the board has split into more than one region, each amazon carries a badge with the empty squares of her region, gold when the region is sealed. While every amazon still shares one region, no badge shows: all would say the same.
- **The end.** The action panel names the winner and why: "Alice wins · Bob cannot move", or "sealed off, 46 to 36" for a game set to end when sealed off.
- **Board views.** A view menu at the board's bottom right (`ViewMenu.svelte`), as Gnostica's: its button (three sliders) opens a list of Coordinates, Territory, Room badges, Red dust (the arrows' red dust over their craters, off by default), a Turn board 90° row and Top-down view (off by default). Each option row shows its icon, its name and a dot filled when on; the turn row has a button at either end, anticlockwise on the left and clockwise on the right, each turning the board a quarter that way. The list stays open while options are changed, closing on a tap anywhere else or Escape, so only its button covers the board. On a phone held sideways the button sits at the foot of the column beside the board, its list opening up over the prompt. Each option is a title preference. Coordinates are carved into the top of the wall round the squares: letters at the end of the files nearest the viewer, numbers on the left.
- **Rules reference.** A (?) chip in the header opens the goal, a turn, the opening rule in force, and how territory is counted, with what the chosen ending does.
- **Replay a turn.** A turn in the History panel is a button that replays it on the board. Swaps and called games are listed, not replayed.
- **At rest.** Page loads, server syncs and view switches show the board as it is. Reduced motion shows every state at rest.

## Coexistence and precedence

- **Craters under everything.** A crater is part of the board: the wall's shadow, territory, the last-turn wash and every mark draw over it. It appears as its arrow lands, drops in and is pulled out with it.
- **The near wall in front of the nearest row.** In the tilted view the wall along the near edge is drawn again over every piece, mark and crater, moving and flying ones included, so it hides the feet of whatever stands on the nearest row as the board's own picture hides that row's near edge. Anything higher than the wall stays clear of it. The coordinates and tap targets lie over it.
- **Badges over pieces.** Badges are drawn in a layer above every piece, so an arrow standing nearer the viewer never hides one. A badge sits at its amazon's near right. On the nearest row of the tilted view the near wall is drawn over it, so it sits a little higher there, its number clear of the wall and the bottom of its rim behind it. An amazon on the move has no badge until she lands.
- **Pieces on the move over pieces at rest.** A moving amazon, a flying arrow and its dust are drawn above every other piece until the step lands, then take their place in the far-to-near order.
- **Choices and a step playing.** Rings, dots and stars fade over 0.12 s as the step they led to starts; taps on them do nothing until the new state lands (`updatingVisibleState`). The pointer ghosts hide while a step plays.
- **Destinations over amazons.** A square's tap target lies over the pieces, so a dot on the square behind an amazon takes a tap on her crown there.
- **History View.** Nothing is chosen or offered; territory, badges and the last-turn wash follow the state shown.
- **Board views and a step in flight.** Coordinates, flat or tilted, and turning the board change where pieces lie, so each lands a playing step at once (`moveInterrupter.interrupt()`). Territory, badges and red dust move nothing and leave it playing. A view switch lands the step and drops the rest of its replay (`abandon()`).
- **One arrow id on two squares.** An arrow's id is its place in the order shot, so an exploration and the game can put one id on different squares. The board keys arrows by id and square (`arrowKey`), so the one that goes is pulled out while the other drops in.

## Shared visual state

- **Board pieces** (`BoardAnimator.amazons`, `arrows`, `moving`, `flights`, `dust`, `turning`).
    - _Meaning:_ the pieces the board draws, which amazons are on the move, which arrows are in the air, and the heading each amazon partway round a turn has reached.
    - _Producer and consumers:_ produced by `BoardAnimator.present` from the step's `from` and `to` boards, diffed by id; read by `Board.svelte`.
    - _Lifetime and validity:_ writable deriveds of the state shown, set to it again when the step lands (`afterAnimations`) or on an error. A landing after a view switch leaves the pieces to the state now shown.
- **Chosen amazon** (`AmazonsGameSession.selection`, registered with `localSelections`).
    - _Meaning:_ the amazon to move. It belongs to the player who chose her (`selectionOwner`).
    - _Lifetime and validity:_ cleared when a state is published; your own Undo of a move chooses her again (`restagedMove`), and the next Undo lets her go. Valid only while she can still move.
- **Hovered square** (`Board.svelte` `hovered`).
    - _Effect:_ the ghost amazon on a destination, or the ghost arrow on a target. A touch never sets it.
- **Board view preferences** (`showCoordinates`, `flatBoard`, `quarterTurns`, `showTerritory`, `showRoom`, `redDust`).
    - _Lifetime and validity:_ per viewer, kept across games, unaffected by history.
- **Decoded images** (`board/decodedImages.svelte.ts`).
    - _Meaning:_ the board's picture on show and the looks' sheet, decoded before the board and its pieces draw; the other views' pictures follow at low priority.

## Render ownership

- **Pieces.** Each amazon and arrow is a window on one sprite sheet (`LookImage.svelte`, `board/pieceLooks.ts`), pre-rendered by `pnpm run render-looks` from the ray-marched shapes in `board/art/amazonDesigns.ts` (the archer, `ARCHER`) and `board/art/pieceLight.ts`. Each look's pixels are lit by a sun fixed to the screen, so every quarter turn shows the same light. Arrows have eight looks, one for each way they lean; amazons have eight for each colour, one for each way they face on screen (`amazonHeading`, which a quarter turn changes). The shadow at her feet is a look of its own for each heading, the same for either colour (`amazonShadowLook`), drawn in her piece under her body, so it stays on the ground as she lifts, hops and rocks back. Seen from straight above she is drawn 1.25 times as large (`FLAT_AMAZON`), as she is mostly crown and shoulders there.
- **Board.** The top with its wall (two chequer parities, as a quarter turn swaps which squares are dark on screen, each ray-marched as the tilted view and as the flat one sees it), the wall's shadow over the squares, the near wall alone, the plinth's face and the shadow on the table are pictures from `board/art/boardLight.ts`. The top, the shade and the near wall share one box (`BoardView.top`), which reaches above the plan (`BoardView.plan`) by the wall's height. The board draws once the top, the shade and, tilted, the near wall have decoded. Each arrow's crater is a look on a sheet of its own (`board/art/craterLight.ts`, a height field drawn as each view sees it; one for each way an arrow leans, in pale and dark stone), chosen by `craterLookAt` and placed by `BoardAnimator.scar`. The crater has two sheets, plain and with the arrow's red dust over it; the Red dust option chooses between them (`craters`).
- **Motion.** Owned by `BoardAnimator`, on the step's timeline; every moving node goes through a pose (`svgPose.ts`) that writes `translate()`, `rotate()` and `scale()`, never `matrix()`. An amazon mid-turn shows the heading she has reached (`BoardAnimator.turning`). The shadows of arrows in flight are radial-gradient ellipses. Steps without an action finish within 0.18 s: amazons slide, arrows drop in or are pulled out as they fade.
- **Marks.** Each kind of mark is one path over all its squares (`board/marks.ts`), faded node by node.

## Regression checklist

| Check                                                                                                            | Verified                                 |
| ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------- |
| A turn moves, shoots, and Undo takes back the shot, then the move with the amazon still chosen, then lets her go | `tests/table.spec.ts`, `session.spec.ts` |
| A tap off the choices lets go                                                                                    | `tests/table.spec.ts`, `session.spec.ts` |
| A tap on a square's centre reaches it among pieces                                                               | `tests/table.spec.ts`                    |
| Swap, and Undo offers it again                                                                                   | `tests/table.spec.ts`                    |
| Both endings show their reason                                                                                   | `tests/table.spec.ts`                    |
| The view menu hides territory and badges, flattens and turns the board                                           | `tests/table.spec.ts`                    |
| No `matrix()` with an offset, every node back at rest, in both views                                             | `tests/motion.spec.ts`                   |
| Steps without an action within 0.2 s, an exploration's arrow pulled out and dropped in                           | `tests/undo-timing.spec.ts`              |
| Taps ignored while a step plays; a choice belongs to its maker                                                   | `session.spec.ts`                        |
| Pieces look right on phones and at every quarter turn                                                            | manual                                   |
| The near wall hides the feet of pieces and craters on the nearest row, tilted, at every quarter turn             | manual                                   |
