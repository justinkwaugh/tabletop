# Rules interpretations

Choices made where the rules leave room, or where online play needs a firm rule. The rules are Walter Zamkauskas's (1988), as played on [AbstractPlay](https://abstractplay.com/) (source: `AbstractPlay/gameslib`, `src/games/amazons.ts`) and LittleGolem. Tests in `src/definition/game.spec.ts` and `src/definition/competition.spec.ts` cover each reading.

## Board and setups

- **A 10×10 board**, squares named A1–J10: letters for the files from White's left, numbers for the ranks from White's side.
- **Three setups**, as AbstractPlay offers them; Default is the default.
    - **Default**: White on D1, G1, A4, J4; Black on A7, J7, D10, G10.
    - **Cross**: amazons of one colour face each other across the board. White on A4, J4, A7, J7; Black on D1, G1, D10, G10. LittleGolem shows the same position.
    - **Scrambled**: the colours alternate around the board. White on D1, J4, A7, G10; Black on G1, A4, J7, D10.

## A turn

- **White moves first.** A turn is two steps: move one of your amazons like a chess queen (any distance in a straight line along a rank, file or diagonal, never over or onto an amazon or arrow), then have that same amazon shoot an arrow from where she landed, moving the same way. The arrow stays on its square for the rest of the game.
- **An amazon may shoot back over or onto the square she just left.** So a moved amazon can always shoot, and only the move can be impossible.
- **Each amazon faces the way she last moved or shot**, into the board at the start. The state keeps it for the board to draw; it plays no part in the rules.
- **Each step is its own action**, so Undo takes back the shot before the move, and history shows the turn as one entry ("D1–D7 → G7").

## Balancing the first move

The First move option, as AbstractPlay offers it:

- **Pie rule (the default).** After White's first turn, move and shot, Black may take it over instead of moving: the players trade colours, and the player now playing Black moves next. The swap is open only on that turn and cannot be swapped back.
- **No first shot.** White's first turn is a move without an arrow; every later turn shoots. AbstractPlay offers this instead of the pie rule.
- **None.** Nothing makes up for White's first move.

## End of the game

- **The player who cannot move on their turn loses**, so the player who made the last move wins. There are no draws. Only the move can be impossible (see above).
- **End when sealed off** is an option at game creation, off by default. Once no region of the board holds both sides' amazons, the game ends after the turn that sealed it. A region is the squares joined by a king's step, arrows excepted. Each side's room is the empty squares of the regions only its amazons stand in, which is AbstractPlay's "Territory" count. The side to move wins only if it has more room; on a tie the side that just moved wins, as the side to move runs out first. A region whose shape wastes moves can make a square count overstate what a side can really play, which is why the option is off by default; players playing on settle it exactly.
- **An opening move without a shot cannot end the game**: before any arrow, only amazons block amazons, too few to shut either side in or seal a region off. The handler asserts it.

## Who plays White

- **The White option** chooses at game creation: Random (the default), the game creator, or the opponent. The creator is the seat whose user created the game; in a local game, where every seat belongs to that user, it is the first seat. If the creator does not play, White is drawn by lot.
- **Tournaments** seat players in order: seat one plays White whatever the option says; the tournament and league forms show the option as "Seat one".

## Scores

- **Amazons is won or lost**: the winner scores 1 and the loser 0.

## What the table shows

- **Territory**: each player's room, as above, and the contested squares, are shown on the player cards throughout the game, as AbstractPlay shows its Territory count; a board overlay, which players can switch off, tints each sealed region in its owner's colour.
- **Room badges**: each amazon can carry a badge with the empty squares of her region, switchable too.
