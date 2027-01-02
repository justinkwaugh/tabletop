# Rules interpretations

Streetcar Suburb is Drew Edwards's game (2022), published as a free print-and-play and implemented here with the designer's permission. The rules followed are the designer's rules page (streetcar.drew-edwards.com/rules), with its variants page for the penalty option and Abstract Play's implementation (MIT licence, `AbstractPlay/gameslib`, `src/games/streetcar.ts`), which the designer links as a place to play, for points the rules leave open. Tests in `src/definition/game.spec.ts` and `src/definition/competition.spec.ts` cover each reading below.

## Board and pieces

- **The designer's board**: 52 hexagons, points up, in rows of 8, 7, 6, 5, 5, 6, 7 and 8, the top half half a space to the right of the bottom half; it looks the same turned half round.
- **Spaces are named as Abstract Play names them**: a letter for the row, A nearest the first player, and a number for the column of an 8 × 8 grid. An edge is named by a space it bounds and the side it lies on, from the space it lies E, NE or NW of where it bounds two (D4E is the edge between D4 and D5).
- **Houses in the four printed colours**, 13 each of blue, yellow, black and white, placed one to a space at random.
- **No supply limit on cubes**: the box has 16 of each colour, and about 7% of random games would need more of one, but the rules say nothing of running out. As on Abstract Play, every building gets its full height.
- **Lines run along every edge of every space**, the board's outer edges included, as in the designer's scoring example.

## Start

- **The first player draws red lines, the second purple**, the colours of the designer's examples. The First player option (Random, the default; the game creator; the opponent) picks who that is. Tournaments seat the first player in seat one.
- **The first turn is lines only**: the first player draws streetcar lines and removes no house.

## A turn

- **Every later turn draws lines and removes one house, in either order.** Each line and the house are separate actions, so Undo steps back one at a time.
- **Two lines that share a corner.** The rules' "2 adjacent grid lines" is read, as the variants page's "2 contiguous lines" and Abstract Play have it, as two edges meeting at a corner. Neither needs to touch the player's earlier lines.
- **The second line is required whenever one can extend the first** ("If there's no room to draw a second line after your first, just draw 1 line"), as on Abstract Play.
- **A player with no edge they may draw removes a house and ends the turn.** The rules do not say. On Abstract Play every move needs at least one line, with no pass, so such a player could only resign or run out of time. It is very unlikely: it never came up in 23,000 simulated games, 3,000 of them with both sides trying to close streets, and no player began a turn with fewer than 49 edges to draw.
- **Different colours never touch**: no corner may have lines of both colours, and no edge holds two lines.

## Houses and buildings

- **Any house not next to a building may be removed**; the player keeps it. Houses next to a building are flipped and stay.
- **After the removal, every empty space with exactly three houses round it gets a building**, the space just emptied included, all at once. Three of a colour give three cubes of it; two of a colour two cubes of it; three colours one cube of the fourth. A space with four or more houses round it gets nothing until removals bring it to three; one with fewer never will.

## End and scoring

- **The game ends after the turn that leaves no house to remove**, whether because no houses are left or because every one left is next to a building. A player who takes that house first still draws their lines.
- **Each house a player took scores a point per cube of its colour their lines reach.** A building is reached when any of its six corners is on one of the player's lines; it counts once however many lines touch it.
- **Each separate line costs the penalty**, where a line is a run of edges joined at corners. The penalty is −10, the printed rule, by default; the designer's variants page says it may be raised or lowered, without giving values, and the Penalty option offers −5 and −15, as Abstract Play does.
- **The winner** has the higher total; on a tie, the most points in a single colour (before the penalty). Past that the game is a draw. Final scores are each player's totals, which may be negative.
