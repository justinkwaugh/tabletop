# Rules interpretations

Choices made where the rules leave room, or where online play needs a firm rule. The rules are Mitsuo Yamamoto's King's Valley (Logy Games, 2006) and King's Valley Labyrinth (2014), from [Logy Games' English pages](https://www.logygames.com/english/kingsvalley.html), with gaps read as [AbstractPlay](https://abstractplay.com/) plays them (source: `AbstractPlay/gameslib`, `src/games/valley.ts`). Tests in `src/definition/game.spec.ts` and `src/definition/competition.spec.ts` cover each reading.

## Boards

The Board option offers four boards; Classic is the default.

- **Classic**: 5×5, cells A1–E5, the valley on C3. A king and four soldiers a side.
- **Labyrinth** (2014): 7×7, the valley on D4, with four pillar stones fixed on B3, F3, B5 and F5, the marks of Logy Games' board. A king and six soldiers a side. Logy's English rules text still says "one of the four Soldiers", but its setup, its Japanese page and AbstractPlay give six.
- **Moon Labyrinth** (2024): the 7×7 board with its four pillar stones starting on B2, F2, B6 and F6, as in Logy Games' 2024 edition and AbstractPlay, and moving (below).
- **Hex**: King's Valley Hex, a rhombus of 25 hexagons, five to a side, from Logy Games' board. Rows run A–E across, numbered 1–5 from the light side; each row sits half a cell to the left of the one below, so a cell touches two cells in each neighbouring row. Pieces slide six ways: along the row, and along the two lines of hexes up and down. The rules are otherwise the square game's.

## Setup

- **Each side's pieces fill its first row**, the king in the middle: light on row 1, dark on the last row.
- **Corners** is a lineup offered for Hex only, at game creation, off by default: each king starts in its side's wide corner, light on A1 and dark on E5, at either end of the long line through the valley, with two soldiers flanking it along each edge (light on A2, A3, B1 and C1; dark on E4, E3, D5 and C5). It is this implementation's alternative start, not one Logy Games publishes.
- **Retrieve the King** is an option at game creation, off by default: the kings trade places, each starting where the other side's king would. Logy Games gives it for Classic; it applies to every board and either Hex lineup here, as AbstractPlay applies it to both its Labyrinths.
- **The light side moves first.** The First player option chooses who plays it: Random (the default), the game creator, or the opponent. The creator is the seat whose user created the game; in a local game, where every seat belongs to that user, it is the first seat. If the creator does not play, the first player is drawn. Tournaments seat players in order: seat one plays light whatever the option says.

## A move

- **Every piece slides like a chess queen** (six ways on Hex) and must go as far as it can: it stops only on the last open cell before the board's edge, another piece or a pillar stone. There are no captures and no passing.
- **Only a king may stop in the valley. A soldier may slide across it**, as Logy's English rules forbid only stopping there and AbstractPlay plays it. A soldier whose slide would end on the valley cannot move that way at all, since it may not stop short.
- **The first player's first move must be a soldier.** Logy states it for Classic and Labyrinth; it applies to every board. The second player's first move is free. A pillar push may be the first move.

## The Moon Labyrinth

- **Each player starts with three moon tokens.** Instead of moving a piece, a player may spend one to push a pillar stone one step along a row or file onto an open cell, never into the valley.
- **No take-backs**: a pillar stone may not be pushed straight back to the cell the previous move pushed it from. Any piece move in between frees it.
- A push ends the turn like a move, and the game can end on it (below).

## End of the game

- **A king that comes to rest in the valley wins at once.**
- **A player whose king cannot move when their turn begins loses**, reading Logy's "If King is fixed on the square he can't move at next turn, game is lose" literally, as AbstractPlay does. So a move that traps the opponent's king wins, but a player who boxes in their own king loses only if it is still boxed in when their next turn comes: the opponent's move may free it. A move that traps both kings wins, since the opponent's turn comes first. A player whose king can move always has a move, so no other stalemate arises.
- **King's Valley is won or lost**: the winner scores 1 and the loser 0. The rules have no draw; a game ends only by one of the two endings above.
