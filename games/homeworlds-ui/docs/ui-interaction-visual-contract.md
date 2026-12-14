# Homeworlds UI interaction visual contract

## Visual intents

Choice marks are cyan (`--hw-mark`) and lie on the table round a piece's footprint, seen through the board's view: a rounded triangle round a lying ship, a rounded square round a Bank tower. A system the ship can move to is marked by its own ring.

- **Choose a ship.** On the viewer's turn, each of their ships that can do something carries a solid cyan mark. Tapping one, or Enter or Space on its focused hit area, chooses it. The chosen ship's mark thickens and the other ships' marks fade to 40%. The prompt then shows the ship's powers as icon-and-word buttons in the colour that grants each one, with Sacrifice in the ship's own colour. When a ship can do only one thing, that power is chosen with the ship, unless it is Build or Sacrifice. During a sacrifice's build actions, a ship that can only build builds as soon as it is tapped.
- **Let go.** Tapping anything that isn't a choice lets go of the chosen ship. That includes the table, a system's ring, another player's ship that can't be captured, or the chosen ship again before a power is picked. Undo takes back the latest step instead: the power, then the ship. After a power is picked, tapping the chosen ship again returns to its power choices. Tapping another ship of the viewer's that can act chooses it instead.
- **Move or discover.** With Move picked, the prompt reads "Move [ship] along a lane, or discover a star in the Bank". Each system the ship can reach gets its ring dashed in cyan, in whole dashes all round (`ringDashLength`, `stage.spec.ts`), and the lane to it drawn as a solid cyan line. Its tap area is the whole ring. Each Bank tower it can discover gets a dashed cyan mark. Other lanes stay faint threads with a dot at each end.
- **Trade.** The prompt reads "Trade [ship] for a Bank piece". Each Bank tower of the ship's size in a colour it can take gets a dashed cyan mark.
- **Capture.** The prompt reads "Capture a ship circled in red". Each ship that can be captured gets a dashed red mark and becomes the tap target. It is named "Capture …" for assistive tech.
- **Build and Sacrifice.** Choosing either commits at once, with no target.
- **Blow up a system.** Each overpopulated colour shows a round badge with a star in that colour to the left of its system, stacked when one system has more than one. Tapping a badge declares the catastrophe. The prompt adds "blow up a system" to its line. Badges are hidden while an action plays; on a step without one (Undo, a history step) each rides with its system's ring (the animator's riders, `riders.spec.ts`).
- **Build a homeworld.** At the start, every Bank tower the viewer can take carries a dashed cyan mark. The prompt asks for the first star, then the second star, then a Large ship. Each piece chosen flies from its Bank tower to the home system (the map making room and closing up as for a move, with no effect), and the Bank's counts drop as it lifts off; Undo flies the latest piece back. The choice marks wait until it lands. A pick is the player's own choice rather than a state shown, so the board's animator plays it on its own timeline, outside any `AnimationContext`: the next pick, an Undo or any state shown lands it at once (`homeworld-picks.spec.ts`). "Build homeworld" then only passes the turn token, the pieces being home already. "Build homeworld" commits, prefixed by "A small universe." when the sizes make one.
- **End the turn.** Pass, or End turn, is a button inside the prompt line. When ending the turn would leave the viewer with no ship at home, the button reads "Pass and lose" or "End turn and lose", ringed in red, and every other choice stays in the prompt, since a move may still bring a ship home. With nothing else left to do, the prompt reads "No ship of yours at home: End turn and lose". When ending the turn would draw the game, because neither player would have a ship at home or because the position the opponent then faces would come round the third time, the button reads "Pass and draw" or "End turn and draw", without the red ring (`table.spec.ts`).
- **Choices go on commit.** From the tap that commits an action until its state is shown, every choice mark is hidden at once, with no fade, and taps on the board do nothing. System rings and lanes fade back to quiet.
- **An action plays.** Every action plays in three phases: the map makes room for what arrives, the pieces fly, then the map closes up behind them. Each action shows its colour:
    - Move or discover (yellow): sparks across the table where the ship lifts off, a comet's tail that lets go of the ship at 70% of its flight, and yellow landing ripples.
    - Capture (red): a beam from the capturing ship, which is the one the viewer chose, or for anyone else the captor's largest ship in the system. A lattice net then closes round the captured ship and tows it over to the captor's side, and it lands with a red ripple.
    - Build (green): a wireframe of the new ship traced edge by edge where it lands.
    - Trade (blue): a spiral on the table and a tether with orbs between the outgoing and incoming ships. The incoming ship lands where the outgoing one stood and no other ship moves: a fleet runs largest first, then each size in the order its ships came (`board/layout.ts`), and a trade keeps the ship's place in that order.
    - The trail and the tether fade through each path's own stroke or fill opacity (`--shown`), never as a group.
    - Sacrifice: rings close on the ship and a sphere of light flares as it lifts off, in the ship's colour.
    - Catastrophe: the system trembles, then goes off like a nova in its colour, with heat, a fireball, shockwave rings and shards.
- **Acknowledge my move.** On the viewer's own Move or Discover, the ship rises 16 units as the room is made. The ring it is headed for lights cyan while it grows, then eases into its own resting colour, opacity and width, so nothing changes as the move lands.
- **Turn token.** It sits in a socket cut from the top right corner of the active player's card; every card has the socket, so the cards keep their shape as it passes. The card's face, its stars, glow and rim in the player's colour, is drawn as SVG shapes with the socket cut out (`components/cardOutline.ts`), with no mask, filter or shadow. When a step passes the turn, the board's animator passes the token on its own timeline: both cards hold it (`model/turnToken.svelte.ts`) while it scales out of one and into the other (0.18 s, at once in a step without an action), ending with the board's motion; then the state shown decides again. A silent swap moves it without motion. It is a picture, not a control.
- **Winner and draw tokens.** When the game ends, an end token is put in the turn token's place (`components/EndToken.svelte`), drawn in the turn token's style: a black disc ringed in cream, a sunburst over a four-colour rainbow (red, yellow, green, blue) with a disc where the turn token's Earth is, the words across a cream band, five stars under the rainbow, HOMEWORLDS round the top. The winner token, on the winner's card, has a gold sunburst behind a Large red with a Medium green and a Medium blue at its sides and a Small yellow in front, a gold disc with a star, "I WON!" and WINNER TOKEN round the bottom. The draw token, on both cards, has a silver sunburst behind a level hanging balance, its strings cream thread edged in black; on each pan stand that player's home stars, stacked as on the board, the bigger below, both towers to one scale; then a silver disc with a white star, "WE DREW!" and DRAW TOKEN. The home stars are those the homeworld was founded with: from its action, from the First Game preset for that seat, or the homeworld as it stands in a prepared position with neither (`session.homeStarsOf`). The cards hold no "Winner" text. The step that ends the game scales the turn token out as usual, leaving the socket empty, then sets the end token down in each of its sockets, from 1.45 times its size and turned 24°, over 0.28 s (`model/turnToken.svelte.ts` holds it hidden until then). A quick step, such as one through history, sets it down while the turn token goes, so the step stays within its time. Stepping back from the end scales it out as the turn token comes back; a step without an action swaps them at once (`effects.spec.ts`).
- **Prompt row.** One row above the board shows the last move while the viewer waits, their prompt on their turn, and the result at the end. History lines name systems in small capitals and draw pieces as they stand on the table.
- **Board views.** Toggles at the board's bottom right: Top-down view, Map turned 45° (the map laid flatter, for a wide screen), and Far side (the table seen from the other player's side). Each is a title preference.
- **Room on the map.** From the start the board is framed with room for both homeworlds and a row of systems between them, each kept the size of a Large star with a Large ship either side (`board/layout.ts`). The homeworlds stand where they will with one row between, and the first system found lands midway between them without either homeworld moving or the board shrinking, but for the Bank stepping aside if the system comes too close to it; the rows only push the far homeworld out from the second (`layout.spec.ts`).
- **Counts.** Every Bank tower shows its count on a chip at its near right, just above the tip of the tower in front of it, on the part of the tower left in view, so no count sits on another tower (`board/bank.ts`, `bank.spec.ts`). In the top-down view the chip sits at the tower's near right corner. In the top-down view, a stack of same-size stars in a system shows its count too. It moves with its stack's lead star, and on an action steps aside on the step's timeline and comes back as it ends (Twin stars scenario, `riders.spec.ts`).
- **Help.** The ? button in the header opens a popover listing what each colour does, plus sacrifice and catastrophe.
- **Replay a turn.** A turn in the History panel that changed the board is a button that replays it on the board, highlighted while it plays. A turn that only passed has nothing to replay and is plain text.
- **How the game ended.** When the game ends by its rules, the History panel's first line under Game over says why: whose homeworld is gone or empty of their ships and who wins, or why it was drawn. A called game shows the call instead.
- **At rest.** Page loads, server syncs, view switches and the board's own reframing show the table as it is, without motion. A player whose system asks for reduced motion sees every state at rest.

## Coexistence and precedence

- **Chosen ship and its targets.** These coexist. The chosen ship keeps its thick mark and the other ships stay faded while target marks and open lanes show.
- **Ship marks and catastrophe badges.** These coexist on the viewer's turn. Choosing a ship leaves the badges in place, and either commit closes the other.
- **Capture targets and ship choice.** A capturable ship is never one of the viewer's own, so a ship is never both a capture target and a choosable ship.
- **Move and discover.** One power, Move, offers both. System marks and tower marks show together.
- **Trade and discover.** These never overlap: Bank tower marks come from the one power picked.
- **Choices and a move playing.** The move wins. Every mark hides on commit, taps are ignored (`session.choosing`), and catastrophe badges hide while the animator is moving.
- **History View and choosing.** Nothing is choosable while history is viewed: no marks, no hit areas, no badges. The prompt row shows the shown state's last move.
- **Hotseat.** A selection belongs to the player who made it, and the next player never inherits it.
- **Board views and a move in flight.** Any toggle, or a 5% change in the board box's shape, lands the playing move on its end state at once. Choices come back when the move's scheduled length is over. A view switch also drops the rest of a replay (`abandon()`).
- **Replay and the History panel.** While a replay plays, the panel keeps the entries it showed when the replay started and highlights the one replaying. A second replay is ignored until the first ends.
- **Undo, history steps and colour effects.** Only an action played forward, live or in a replay, shows its colour effects. Undo and a history step glide the pieces in under 0.2 s with none.
- **Reduced motion and every motion intent.** Reduced motion wins: each state shows at rest.

## Shared visual state

- **Turn selection** (`session.svelte.ts`: the staged `ship` then `power`, read as `selectedShip` and `selectedPower`).
    - _Meaning:_ the ship the viewer chose and what it will do.
    - _Producer and consumers:_ produced by `selectShip`, `choosePower`, `letGo` and Undo. It is read by the board's marks, lanes and hit areas, and by the prompt.
    - _Lifetime:_ cleared on every presented transition (the default `keepsLocalSelections`), on let go, and step by step by Undo.
    - _Validity:_ `selectedShip` applies only while the ship is in `shipPowers`, which is empty off the viewer's turn and in History View. It also applies only to the player who made it (`selectionOwner`).
- **Homeworld selection** (the staged `stars` then `shipColor`).
    - _Meaning:_ the pieces chosen for the viewer's homeworld.
    - _Effects:_ drives the home system drawn before commit (`homeworldPreview`), the Bank with those pieces taken out (`shownBank`), and the prompt.
    - _Lifetime and validity:_ as for the turn selection, and only while `canCreateHomeworld`.
- **Choosing** (`session.choosing`).
    - _Meaning:_ false from the tap that commits an action until the state it made is shown, and while any other change is being shown.
    - _Effects:_ hides every choice mark at once (`.updating`), quiets the open lanes and rings, and makes board taps no-ops.
- **Capture beam source** (`session.capturedBy`).
    - _Meaning:_ the ship the viewer chose to capture with, which the beam comes from.
    - _Producer and consumers:_ set by `capture()` and read by the board animator.
    - _Validity:_ applies only to an `own-action` capture of the same target. Otherwise the captor's largest ship in the system is used.
- **Board drawing** (`BoardAnimator`: `pieces`, `flying`, `landed`, `leavingBank`, `reachedBank`, `moving`, `ripples`, and each action's effect, which owns its nodes and whether it is drawn: `capture` (`beam`, `net`), `trail`, `wireframe`, `trade`, `implosion` and `nova`, in `animators/effects/`).
    - _Meaning:_ what the board draws while an action plays: pieces in flight drawn over everything, pieces landed drawn in order by where they landed, among the pieces that moved over for them reckoned where they now stand, Bank counts that change only as a piece lifts off its tower or lands on it, and which effect groups exist.
    - _Producer and consumers:_ produced by `BoardAnimator.present` and read by `Board.svelte`.
    - _Lifetime and validity:_ everything resets when the move lands (`afterAnimations`), on an interrupt, or on an error. A presentation that a view switch left behind is not played.
    - _History:_ history steps and Undo glide without effects. Replays play each action in full.
- **Camera** (`BoardAnimator.camera`).
    - _Meaning:_ holds the board where it stood on screen when a move changes the board's frame, then eases into the new frame with the room or the Bank.
    - _Lifetime:_ one move.
- **Board box** (`session.boardBox`).
    - _Meaning:_ the board's width over height in 5% steps, so the Bank is placed for the room it has. A phone's address bar coming and going doesn't change it.
    - _Effects:_ a change interrupts a playing move.
- **Board view preferences** (`flatBoard`, `wideMap`, `turned`).
    - _Lifetime:_ per viewer, kept across games and sessions, and unaffected by history.
    - _Effects:_ each toggle interrupts a playing move.
- **Replaying entry** (`History.svelte` `replaying`).
    - _Meaning:_ the turn being replayed, plus the list frozen at its start.
    - _Lifetime:_ cleared when `replayRange` settles or throws.
- **Side column fold** (`GameTable.svelte` `foldChoice`, through `DefaultTableLayout`'s `sideFolded`).
    - _Meaning:_ whether the side column is folded to its rail (`SideRail.svelte`): tab icons first, then the history controls. Folded by default on a phone held sideways (`(max-height: 520px) and (orientation: landscape)`), open elsewhere; the fold only exists at 640 px wide and up.
    - _Lifetime:_ the player's own fold, unfold or rail tab holds until the screen turns between sideways and not; it is not kept across page loads.
- **Prompt row height** (`holdTallest.ts`, the phone `min-height: 2lh`).
    - _Meaning:_ the tallest height the row has reached at its current width. On a phone it starts two lines tall, since the Move prompt and long names wrap there.
    - _Lifetime:_ a new width or a remount starts it over.

## Render ownership

- **Motion.** `BoardAnimator` owns every piece, ring, lane, Bank and effect motion, in the action's `AnimationContext` timeline: it stages and schedules the step, and each effect in `animators/effects/` adds its tweens to that timeline from its flights (`play`). All durations scale by `TEMPO` (`animators/tempo.ts`), and so do the CSS fades (`--fade`). Moving nodes and the pips pressed into each face are placed by `translate()`, `rotate()` and `scale()`, never a `matrix()` with an offset: Firefox leaves that offset out of the CSS zoom the board is drawn under.
- **Layer order** is maintained, since each effect wraps the pieces in flight. From the back:
    1. the Bank's board
    2. system rings and names
    3. lanes
    4. shadows
    5. landing ripples
    6. lift-off sparks
    7. the catastrophe's heat
    8. the sacrifice's rings
    9. the trade's spiral
    10. choice marks
    11. still pieces
    12. Bank counts
    13. top-down stack counts
    14. the net's far side
    15. the beam
    16. the build wireframe
    17. the trade tether
    18. the catastrophe flash
    19. the sacrifice's sphere
    20. the yellow tail
    21. pieces in flight
    22. the tether's orbs
    23. the net's near side
    24. hit areas
    25. catastrophe badges

    Marks lie under the pieces, so a piece is never covered by its own mark.

- **Hit areas.** These are drawn last, over every piece, so a tap reaches its choice among crowded pieces:
    - a ship's area is its drawn outline
    - a system's area is its ring
    - a Bank tower's area is the tower as drawn, from its mark round its foot to its tip, nearer towers over further ones so each takes what it covers (`board/bank.ts`, `bank.spec.ts`)
- **Tap off.** `Board.svelte` wraps the board in a tap catcher that lets go unless the tap lands on an enabled `role="button"`.
- **One board surface.**
    - The board is one SVG under `ScalingWrapper`'s `renderAtViewScale`.
    - A step that frames the board anew holds it where it stood on screen and eases it into the new framing. While it plays, the SVG's frame is padded below to stand as tall as before (`heldFrame`), so the held board overflows no box that has already shrunk; iOS Safari cuts off what overflows the SVG. The padding falls away as the step lands, with the board's size and top unchanged.
    - There are no filters or masks.
    - The starfield is two pre-rendered WebP tiles (`scripts/generate-stars.mjs`), set by their bundled URLs: a path in the stylesheet would be read against the site's page.
    - Effects use gradients and strokes only.
    - A piece at rest is shown as its pre-rendered look (`board/looks.ts`, WebP files made by `pnpm run render-looks` from the `/looks` route) at 5 pixels per table unit, 2.5 times the board's largest fitted scale; zoomed in further the pieces are a little soft. A star's height in a stack only moves its look. Hosted, each look crosses the network, and an image yet to arrive draws nothing, so a piece is drawn as vectors until its look has arrived (`board/lookImages.ts`). Each piece asks for its own look at high priority, and once the table is drawn every look of both views is fetched at low priority, the view on show first, so a move seldom waits on one. The images are held, about 3.4 MB as files, and none is decoded until a piece first shows it. A piece turning in flight is drawn live: Svelte lays it down as the turn starts, at its middle and as it ends, and the board's animator paints every frame between straight onto the same elements (`animators/paintPyramid.ts`), with no Svelte state written per frame. In WebKit, vector pyramids held a discovery to 41 fps; bitmaps 57 fps.
- **Pieces in text.** `PieceIcon` draws a history or prompt piece with the board's own `Pyramid` in the tilted view at one scale (ems per table unit), so sizes compare. A negative block margin keeps a Large piece from spreading the lines.

## Verification scenarios

The UI's specs play each scenario below in the harness, reading the board's marks, prompt and effect groups after each step: `session.spec.ts` and `selection.spec.ts` under Vitest, the rest under Playwright in `tests/`.

| Scenario                | Start                    | Input                                                                   | Expected                                                                                                                          | After                                                        | How                                                           |
| ----------------------- | ------------------------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------- |
| Choose a ship           | Every power              | Tap Alice's Large green                                                 | Chosen mark thick, two others faded; Move/Build/Trade/Capture/Sacrifice in the prompt                                             | Re-tap or a tap on a ring lets go; marks back to plain       | `table.spec.ts`, `session.spec.ts`, `homeworld-picks.spec.ts` |
| Move targets            | Middle game              | Large blue, Move                                                        | 3 systems' rings dashed and 3 lanes cyan, 7 towers marked; other lanes quiet                                                      | Undo returns to the power choices with the ship still chosen | `table.spec.ts`                                               |
| Re-tap and switch       | Middle game, Move picked | Tap the ship; then pick Move and tap another                            | Power choices again, no targets; then the other ship chosen with its own powers                                                   |                                                              | `table.spec.ts`, `session.spec.ts`                            |
| Discover                | Every power, Move picked | Tap a Bank tower                                                        | At +250 ms marks hidden (`.updating`); trail, sparks and ripples play                                                             | Undo glides back with no effects                             | `effects.spec.ts`                                             |
| Capture                 | Every power              | Large green, Capture, tap the red-marked ship                           | One red mark; beam, net and red ripple; ship joins Alice                                                                          | Undo restores 3 ships, no effects                            | `effects.spec.ts`, `session.spec.ts`                          |
| Build                   | Every power              | Large green, Build                                                      | Commits at once; green wireframe and ripple                                                                                       | Undo, no effects                                             | `effects.spec.ts`, `session.spec.ts`                          |
| Trade                   | Every power              | Large green, Trade, tap a marked tower                                  | 3 towers marked; spiral, tether and ripple                                                                                        | Undo, no effects                                             | `effects.spec.ts`, `session.spec.ts`                          |
| Trade in place          | Trade in place           | Outer Small green, Trade, tap Small red                                 | Red lands where the green stood; the other Small green never moves                                                                | Undo, no effects                                             | `layout.spec.ts`, `stage.spec.ts`                             |
| Sacrifice               | Every power              | Large green, Sacrifice                                                  | Ship goes in its colour; prompt "3 green actions: choose a ship End turn"                                                         | Undo back to "Choose a ship or Pass"                         | `table.spec.ts`, `effects.spec.ts`                            |
| Catastrophe             | Catastrophe              | Tap the badge                                                           | Badge hides as the move plays; nova; prompt drops "blow up a system"                                                              | Undo brings the pieces and badge back                        | `table.spec.ts`, `effects.spec.ts`                            |
| Home ship lost          | Home catastrophe         | Blow up green at home, tap the Small yellow, Move, tap home             | "Choose a ship or Pass and lose"; Move and Sacrifice offered; the yellow moves home and the turn passes to Bob                    |                                                              | `table.spec.ts`                                               |
| Build a homeworld       | New game, Players choose | Large red, Small blue, Large green, Undo, Large yellow, Build homeworld | 12 towers marked, then 4 Large towers, then none; each piece flies home as chosen, and back on Undo; Undo brings the 4 Large back | Next player asked for their first star                       | `table.spec.ts`, `session.spec.ts`                            |
| History View            | Every power after Build  | Step back, tap a ship                                                   | No marks, hits or badges; nothing chosen; row reads "The game begins"                                                             | Step forward shows the build with no effects                 | `table.spec.ts`, `effects.spec.ts`                            |
| Replay                  | Every power after Build  | Click the turn in History                                               | Entry highlighted, row shows the earlier state, build replays with wireframe and ripple                                           | Highlight clears at the end                                  | `effects.spec.ts`                                             |
| Toggle during a move    | Every power              | Build, then Top-down view after 150 ms                                  | Wireframe gone within 20 ms, pieces at their end                                                                                  | Choices back at the move's scheduled end (about 0.62 s)      | `effects.spec.ts`; the choices' return time manual            |
| Reduced motion          | Reduced motion on        | Build                                                                   | State shown within about 50 ms; no wireframe or ripple                                                                            |                                                              | `effects.spec.ts`                                             |
| Prompt row on a phone   | 390×844, Every power     | Choose a ship, then Move                                                | Board top stays at 235 px through every prompt                                                                                    |                                                              | `table.spec.ts`                                               |
| Phone held sideways     | 844×390, Middle game     | Open it; tap History on the rail; hold the phone upright                | Side column folded to a rail; the column opens at History; upright, no fold control                                               |                                                              | `table.spec.ts`                                               |
| Panel height            | A long name wraps a line | The line shortens                                                       | The board does not move                                                                                                           | A width change starts over                                   | `holdTallest.spec.ts`                                         |
| View switch mid-move    | Every power              | Build, then a change of representation                                  | Wireframe gone within 100 ms; the switched state shown                                                                            |                                                              | `effects.spec.ts`                                             |
| Opening a game          | Middle game              | Open it                                                                 | The board is at rest when first drawn                                                                                             |                                                              | `effects.spec.ts`                                             |
| Pieces at rest          | Middle game              | Open it and wait                                                        | Every piece is shown as its pre-rendered look                                                                                     |                                                              | `effects.spec.ts`                                             |
| Looks on their way      | Middle game              | Every look 0.4 s late; discover at once                                 | No piece drawn as a look yet to arrive in any frame; all 192 looks fetched                                                        |                                                              | `looks.spec.ts`                                               |
| No offset `matrix()`    | Every scenario           | Each action, Undo and history step, in every board view                 | No node on the board carries a `matrix()` with an offset in any frame                                                             |                                                              | `motion.spec.ts`                                              |
| Steps without an action | Every action             | Own Undo, another player's Undo, history steps and jumps                | Each step's motion ends within 0.2 s                                                                                              |                                                              | `undo-timing.spec.ts`                                         |
