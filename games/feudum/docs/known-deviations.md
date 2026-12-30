# Known deviations

Where this implementation still differs from the rules or a component's published text. `rulings.md` holds readings, which are not deviations. Each line names the rule or component, what the engine or UI does instead, and what governs.

## Rules

- **R-3.1 Waiting on an earlier pouch good:** every seat finalises when it likes and the pouch goods are revealed together once all have finalised; the rulebook lets a later player wait to see whether an earlier one commits a pouch good, and require that player to finalise first. An online table can't ask a player to finalise first, so the pouch goods are revealed together instead. Governs: R-3.1-H1.
- **R-3.2 Forfeiting Defend in turn:** the interface plays Defend at its card's press when it is the turn's card, scoring as the card lands with no chip, and offers no Forfeit for it (Undo still takes it back until the next seat acts), since forfeiting can never do better than the card's 1 vp; the rules let a player forfeit any card. A stored `ForfeitCard` of Defend is still taken. Governs: R-3.2, R-3.14.1.
- **R-3.7.5 The voyage step:** the disc steps on unasked after the first placement, as a System `PlaceDisc` in the cascade of the press that reached it; the rules make each step optional. A user advance answer is still taken. A History recorded with such an answer no longer replays past it: old Games must play forward from their current State, while old History need not remain replayable (`docs/game-rehearsals.md`). Governs: R-3.7-H1.
- **R-3.8 Influence short of markers:** short of markers, the interface asks for exactly as many spaces as the seat holds markers; the rules let it place fewer. An `Influence` naming fewer is still taken. Governs: R-3.8-H1.
- **R-4.4 Mandates and tiles off the seat's turn:** the rulebook lets mandates be played and region tiles stand in for a good at any time. Off the seat's turn the game takes a mandate only where play waits on that seat alone (over the writ limit, or asked for Royal Immunity), and a tile only inside a payment that falls short; on its own turn or off it, no mandate, tile or vessel while play waits on another seat's answer. A mandate is refused while another seat chooses or drafts its card, since it changes the supplies that card reads. Governs: R-4.4-H1, R-4.3-H3, R-4.2-H3.
- **R-4.6.3, R-4.6.4, R-4.6.5 The hidden-bead draw:** the game picks one of the two beads at random; the rules have an opponent hide one in each hand and the actor pick a hand. Governs: R-4.6-H2.
- **R-4.10.1 Nourishing's feeding order:** every seat feeds at once. The seats the game feeds pay when nourishing starts; the seats asked send their feeding in any order, and each applies as it arrives. With a near-empty haversack, arrival order settles whether a seat's region tile still finds a food or a sulfur there: food a seat pays in can feed a seat whose tile comes after it, and a tile that comes first takes what is left. The rulebook feeds every pawn but gives no order. Governs: R-4.10-H4.
- **R-4.12.3 The serfs' collecting order:** the landscapes fill in turn order, as the rulebook reads, and then every serf with a filled landscape collects at once, in any order, each collection applying as it arrives. Where a ruler is owed a marker for targets on two serfs' collections and holds one in its supply, arrival order settles which collection brings it. The rulebook names turn order for the fill and says only that serfs may collect. Governs: R-4.12-H1.

## Component text

None yet.

## Not covered by specs

One line for each entry of the provisional registry (`src/data/provisional.ts`), which `provisional.spec.ts` checks both ways. Confirming a value deletes its entry and its line in the same change.

- **`guild.monk.rosary` The rosary's capacity:** unlimited. Settled by the printed board or a designer ruling. Governs: R-1.4-H3.
- **`guild.farmer.chicken.*` The chicken spaces:** 4, the setup bead on the first. Settled by the printed board or a designer ruling. Governs: R-1.4-H3.
- **`writ.charter.northern-kingdom` Two dots on the Northern Kingdom:** read as badlands-2 and mountain-1. Settled by the physical card beside the board.
- **`writ.charter.*-kingdom` A kingdom charter past its printed values:** 5 or more locations ruled score 9, the top printed value. Settled by the designer's ruling. Governs: R-6.2-H1.

## Reached in play

The scripted games of `completeGame.spec.ts` are held to reach the asks, the dawns, a feudum, a tamed monster and a tended landscape by name. These are proved by their own rule specs only:

- **R-4.2.3 A ferry crossing:** no scripted game takes one. `move.spec.ts`, `media.spec.ts`.
- **R-4.6.6 A krud barrel:** no scripted game invents one. `alchemist.spec.ts`, `knight.spec.ts`.
- **R-4.6 The 18 guild functions:** the scripted games are not held to reach each one by name. `guildTrade.spec.ts`, `guildFunctions.spec.ts` and the Merchant, Alchemist, Knight, Noble and Monk specs.

Reaching them means steering the seats' choices, which changes every scripted game.

## Interface gaps

- **R-4.6.2, R-4.6.3 The pieces of a trade bought on the grown board, on a phone:** the pieces stay at board scale. Upright at 375 × 812 the board grows to about 196 × 277 px, between the outer edges of the guild boards slid in at both sides, and a good measures about 23 px. Held sideways at 812 × 375 the board stands in the map, clear of the guild boards along both edges, at about 94 × 132 px, so a good measures about 11 px and a vessel about 9 px, under a finger's 44 px. Each press still lands on the piece it names, with nothing pressable under another, and each price tab's number keeps a floor of 10 px, standing beside its piece where the foot has no room. The Knight's Tame chips keep a floor too: each chip at least 10 px tall and its red cross 10 px across, so held sideways and on the 1024 × 768 tablet the chip stands about 12 px tall and its cross about 11 px across, the two chips moved apart so they never meet. Held upright, the phone gives the board more than twice the room. Governs: the interface contract's Pick conventions.
- **R-4.6.4, R-4.6.5, R-3.16.3 The pieces of a pull, a push or a feast made on its two boards, on a phone:** the pieces stay at board scale, each press area the drawing's, a feast strip's tab too, its marker and barrel never under 10 px. Upright at 375 × 812 the two boards stand stacked, each about 94 × 133 px, half the trade's board, so a good measures about 10 px. Held sideways at 812 × 375 each board stands at about 96 × 136 px, about a fifth of the view's width, between the magnifiers of the guild boards slid in at both sides, so a good measures about 10 px, a seal about 12 px and a recipe cell about 10 × 7 px, under a finger's 44 px. A push's Rows or Columns chips keep a floor: each chip's words at least 10 px tall, so on a phone a chip stands about 15 px tall, larger than the print's room beside its grid would draw it. Each press still lands on the piece it names, with nothing pressable under another. Governs: the interface contract's Two boards and Rows or Columns.
- **R-4.7 The reeve offer on its guild board:** the spot stays at board scale on the table's own board, at the table's rest: about 14 px across at 375 × 812, 9 px at 812 × 375, 27 px at 1024 × 768 and 36 px at 1440 × 900, its press as small on a phone. Its chip, which places the reeve too, and its red cross keep a finger's 44 px at every width. Each press still lands on what it names, with nothing pressable under another: while the ask stands, the asking board carries no ⌕ and is no read press. Governs: the interface contract's `PlacingDisc`.

## Platform limits

None yet.
