# Rules interpretations

Ponte del Diavolo is Martin Ebel's game, an homage to Alex Randolph, published by Hans im Glück in 2007 (English edition Rio Grande Games). The rules followed are the publisher's rulebook, with Brettspielnetz's English rules, Yucata's and Abstract Play's online versions for points the rulebook leaves open. Tests in `src/definition/game.spec.ts` and `src/definition/competition.spec.ts` cover each reading below.

## Board and pieces

- **10 × 10 only**: the published board. Martin Ebel permits the game here on this board alone, so there is no choice of board. Games begun on the 8 × 8 or 12 × 12 boards once offered still load and play to their end.
- **No supply limits**: the box holds 40 tiles of each colour and 15 bridges shared by both players, but, as on Abstract Play and Board Game Arena, only the board limits how many are placed.
- **Squares are named as BoardSpace names them**: a letter for the column, A at the left, and a number for the row, 1 nearest the first player.

## Start

- **The first player plays light** and opens with two light tiles. The First player option (Random, the default; the game creator; the opponent) picks who that is. Tournaments seat the first player in seat one.
- **The pie rule (Alex Randolph's start rule) is an option, on by default.** After the opening the other player either places two dark tiles, staying dark, or swaps and takes light, opening and all. Dark plays next either way. The swap is open on that one turn only. With the option off the first player stays light and the other player dark.

## A turn

- **Two tiles of your colour on any empty squares, or one bridge on two of your tiles.** The two tiles need not touch. They are placed one at a time: the first may go only where it leaves a square for the second, and the second is then checked with the first on the board. Any legal pair can be placed in some order, so this allows exactly the pairs the rules allow.
- **Islands and sandbanks**: tiles of one colour joined side to side form a group. Four make an island, of any shape; one to three a sandbank. No group may grow past four. An island may not touch another group of its colour even at a corner; sandbanks may meet at corners. Tiles of different colours touch freely.
- **Bridges** join two of the builder's own tiles with one square between them: two apart in a straight line or diagonally, or a knight's move apart (the rulebook's example 7 shows all three). The one or two squares a bridge spans must hold no tile of either colour, and no tile may later go under it. Each tile carries one bridge end at most. Bridges may not cross or touch seen from above, but two bridges side by side may span the same empty square (as Yucata and Brettspielnetz allow parallel knight's-move bridges). A bridge between two tiles of one group is impossible by geometry, so the rules need not forbid it.

## Passing and the end

- **Passing is allowed only to a player who cannot place two tiles** (as on Abstract Play); such a player may still build a bridge instead. A player with no move at all, neither two tiles nor a bridge, passes at once, and the pass is recorded on the action before it.
- **Light passing leaves dark one more turn**, after which the game ends. **Dark passing ends the game at once.** Light and dark are the colours played after any swap.

## Scoring

- **Each network of a player's groups joined by their bridges scores by its islands**: 1, 3, 6, 10, 15, … (n(n + 1) / 2) for 1, 2, 3, 4, 5, … islands. A lone island scores 1. Sandbanks link islands but score nothing themselves.
- **The winner** has most points; on a tie, most islands; then most bridges (bridges standing on the player's own tiles). Past that the game is a draw (the rulebook's shared victory). Final scores are each player's points.
