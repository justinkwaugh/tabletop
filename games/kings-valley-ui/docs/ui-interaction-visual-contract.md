# King's Valley UI interaction visual contract

## Visual intents

- **Choose a piece.** On the viewer's turn, each of their pieces that can slide stands in a cyan ring over a dark band on the board. Tapping one (or Enter or Space on its cell) chooses it: its ring fills with a cyan wash, a cyan dot marks where each of its slides stops, and, with slide paths on, a dotted cyan line runs from it to each dot. Tapping it again, or anything on the board that cannot be chosen, lets it go; tapping another of the viewer's pieces switches to it. The prompt reads "Choose a piece to slide", "Open with a soldier" on the Stag's first move, then "Slide the king on C1 as far as it goes".
- **Facing.** Each side's pieces start facing the other side across the board. A piece faces the way it last moved until it moves again, read from the actions that led to the state shown, so a reload, Undo or the History View shows it facing as it was.
- **Slide it.** Tapping a dot slides the piece there. A mouse or pen over a dot shows a faint piece on that cell, facing the way it would slide. The piece first turns to face its way, the shorter way round, showing each heading it passes and lifting a little off the board (0.06 s, up to 0.16 s for a half turn); then it rocks back as it is pushed off (0.07 s), gathers speed all the way along its line (`power2.in`, 0.2 s for the first cell and 0.075 s for each further one, at most 0.6 s), and slams into whatever stopped it: it carries a little into the stop and springs back, the piece or moving pillar it struck is knocked along and shudders, and a puff of dust spreads and fades where they met, or at the board's edge.
- **Push a pillar.** In the Moon Labyrinth, a player with moons left sees a cyan ring round each pillar they could push. Choosing one marks each cell it may go to with an amber chevron pointing the way; tapping one grinds the pillar a cell along over 0.5 s, shaking as it goes. The prompt reads "Move a piece, or spend a moon to push a pillar", then "Push the pillar on C6 a step".
- **Board style.** Two grounds, each chosen for its shape of board: the square board shows the throne room by default and the hex board the Trident; the Labyrinths are always the throne room. The Red Keep's throne room is bevelled slabs of cream marble, light red marble on the marked cells so a black helm stands out, meeting in soft bevels with no joint between, inside a raised wall of black marble that a sliding piece strikes, a gold-filled groove along its top. The Trident is the riverlands where Robert met Rhaegar: meadow cells with narrow dirt tracks between them and river stones along every bank, the river sunk round the board under a grassy bank, and the fords lower still as gravel shoals, one to a cell: on the hex board the river's three forks meeting in the valley, on the square board a ring of fords round it, corner to corner, with a stream out from each side. Each fork's shoal spills out over its mouth into the river. Pieces on the fords stand down at the water. The Labyrinths' pillars are bare broadswords and longswords, fullered and bevelled, fused into a mound of their own melted feet, scorched dark at the foot and brightening up the blades, the tallest in the middle, each reaching further round as it rises and curling up into its point so that together they spiral up as a flame, an open crown of points to the sky and none turned outward. The plinth's sides match each style.
- **The valley.** Whatever marks the valley lies flush, since a soldier may slide across it. In the throne room it is the Seven's star inlaid flush on black marble: seven straight gold lines, each from one point to the third along, crossing in a lattice, the long points amber and a red rose of seven petals in the middle, one point aimed up the board; at the Trident Robert's warhammer and Rhaegar's longsword lie crosswise on a gravel bar just out of the water, their ends over the stones round it, in water clouded with blood carried off downstream. The hammer is long-hafted with a heavy head, a square face one way and a beak the other, and blood clotted over it; the sword is slender and bright, gilt-guarded, a ruby in its pommel, blood streaked down its blade towards the point. A king that comes to rest there sets a gold flare spreading from it as the slide lands.
- **Trapped.** A king left unable to move as its player's turn begins rocks side to side as the move that trapped it lands.
- **Last move.** The cells the latest move left and reached carry an amber wash and edge, read from the actions that led to the state shown.
- **Player cards.** Each player's banner is their side's: the Stag's gold edged in black, the Dragon's black edged in crimson, with the side's king, the steps its king has still to go to the valley, and, in the Moon Labyrinth, the moons left. The banner of the player to move, and the winner's, is raised.
- **The end.** The action panel names the winner and why: "Alice wins · the king rests in the valley", or "Bob's king is trapped".
- **Board views.** A view menu at the board's bottom right, as Gnostica's: switches for coordinates (A1), turning the board half round, standing the hex board up, and flat or tilted (tilted by default), each on or off; and where the board may show another ground, that ground by name, to switch to it. The menu stays open until a tap elsewhere or Escape. Each is a title preference. A player sees the board from their own side's end; turning it shows it from the other. Hotseat play and spectators see it from the Stag's end. Coordinates are carved into the border: letters along the near edge, numbers along the left.
- **Rules reference.** A (?) chip in the header opens the goal, a turn, the setup in force, moon tokens in the Moon Labyrinth, and the trapped rule.
- **Replay a move.** A move or push in the History panel is a button that replays it on the board. Called games are listed, not replayed.
- **At rest.** Page loads, server syncs and view switches show the board as it is. Reduced motion shows every state at rest.

## Coexistence and precedence

- **Marks under the pieces.** Rings, dots, paths and chevrons lie on the board under every piece, so a nearer piece covers the marks behind it.
- **Things on the move over things at rest.** A sliding piece, a pillar being pushed, the dust and the valley's flare are drawn above every other piece until the step lands, then take their place in the far-to-near order.
- **Choices and a step playing.** Rings, dots, paths and chevrons fade over 0.12 s as the step they led to starts; taps on them do nothing until the new state lands (`updatingVisibleState`). The pointer ghost hides while a step plays.
- **Destinations over pieces.** A cell's tap target lies over the pieces, so a dot on a cell behind a tall king takes a tap on the king's crest there.
- **History View.** Nothing is chosen or offered; the last-move wash follows the state shown.
- **Board views and a step in flight.** Coordinates, flat or tilted, and turning the board change where pieces lie, so each lands a playing step at once (`moveInterrupter.interrupt()`). Slide paths move nothing and leave it playing. A view switch lands the step and drops the rest of its replay (`abandon()`).

## Shared visual state

- **Board pieces** (`BoardAnimator.pieces`, `pillars`, `moves`, `turning`, `moving`, `dust`, `crowning`).
    - _Meaning:_ the pieces and moving pillars the board draws, each piece's latest move (which way it faces), the heading a piece shows while it turns to set off, which are on the move, the dust of a slam and the valley's flare.
    - _Producer and consumers:_ produced by `BoardAnimator.present` from the step's `from` and `to` boards, diffed by id; read by `Board.svelte`.
    - _Lifetime and validity:_ writable deriveds of the state shown, set to it again when the step lands (`afterAnimations`) or on an error. A landing after a view switch leaves the pieces to the state now shown.
- **Chosen piece or pillar** (`KingsValleyGameSession.selection`, by the cell it stands on, registered with `localSelections`).
    - _Meaning:_ the piece to slide or the pillar to push. It belongs to the player who chose it (`selectionOwner`).
    - _Lifetime and validity:_ cleared when a state is published; your own Undo of a move chooses its piece again (`restagedAction`), and the next Undo lets it go. Valid only while it can still move.
- **Hovered cell** (`Board.svelte` `hovered`).
    - _Effect:_ the ghost piece or pillar on a destination. A touch never sets it.
- **Board view preferences** (`showCoordinates`, `flatBoard`, `turned`, `uprightHex`, `squareBoard`, `hexBoard`).
    - _Lifetime and validity:_ per viewer, kept across games, unaffected by history.
- **Decoded images** (`board/decodedImages.svelte.ts`).
    - _Meaning:_ the board's picture on show and the looks' sheet, decoded before the board and its pieces draw; the board's shadow follows at low priority.

## Render ownership

- **Pieces.** Each helm and pillar is a window on one sprite sheet (`LookImage.svelte`, `board/pieceLooks.ts`), pre-rendered by `pnpm run render-looks` from the ray-marched shapes in `board/art/helms.ts`, each helm facing each of the twelve headings a line of the square or hex boards runs on screen (`board/looks.ts` `HEADINGS`). Each look's pixels are lit by a sun fixed to the screen, so the board turned round shows the same light, and a turning helm keeps its light.
- **Board.** Each board shape's top (square 5, square 7, hex, and hex stood up) in each style it is shown in, and its shadow, are pictures from `board/art/tridentLight.ts` and `board/art/throneLight.ts`, painted by `board/art/seenSurface.ts` from the whole height map at once, with cast shadows and darkening in the hollows. Each top is drawn twice: as the tilted view sees it, the higher ground standing up the picture over what lies beyond and reaching `RAISED` above the board's top, and straight down for the flat view (`-flat`). Every board is the same turned half round, so one picture serves both ends. The plinth's sides facing the viewer are shaded paths.
- **Motion.** Owned by `BoardAnimator`, on the step's timeline; every moving node goes through a pose (`svgPose.ts`) that writes `translate()`, `rotate()` and `scale()`, never `matrix()`. Shadows are radial-gradient ellipses. Steps without an action finish within 0.18 s: pieces and pillars slide straight to their cells.
- **Marks.** Each kind of mark is one path over all its cells (`board/marks.ts`), faded node by node.

## Regression checklist

| Check                                                                                                              | Verified                                 |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------- |
| A move slides a piece, Undo takes it back with the piece still chosen, then lets it go                             | `tests/table.spec.ts`, `session.spec.ts` |
| The Stag's first move offers no king                                                                               | `tests/table.spec.ts`                    |
| A tap off the choices lets go                                                                                      | `tests/table.spec.ts`, `session.spec.ts` |
| A tap on a cell's centre reaches it among pieces                                                                   | `tests/table.spec.ts`                    |
| Both endings show their reason; a moon push can win                                                                | `tests/table.spec.ts`                    |
| The hex board slides six ways                                                                                      | `tests/table.spec.ts`                    |
| The view menu flattens and turns the board; each shape keeps its own ground, the Labyrinths always the throne room | `tests/table.spec.ts`, `session.spec.ts` |
| No `matrix()` with an offset, every node back at rest, in both views, for slides and pushes                        | `tests/motion.spec.ts`                   |
| Steps without an action within 0.2 s                                                                               | `tests/undo-timing.spec.ts`              |
| Pieces start facing each other and face the way they last moved                                                    | `facing.spec.ts`, `tests/table.spec.ts`  |
| Taps ignored while a step plays; a choice belongs to its maker                                                     | `session.spec.ts`                        |
| Pieces look right on phones and from either end of the board                                                       | manual                                   |
