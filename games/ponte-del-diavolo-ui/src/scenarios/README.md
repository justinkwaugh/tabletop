# Ponte del Diavolo scenarios

The dev harness lists these under **Scenarios**. Alice plays first, so white, and Bob red, on the 10 × 10 board unless named; loading one again starts it over. Regenerate them with `node scripts/build-scenarios.mjs` after building `@tabletop/ponte-del-diavolo`. New games are always 10 × 10; the small (8 × 8) and large (12 × 12) boards appear only for games begun on them before that, which must still play to their end.

- **Scoring chances.** Each side has two islands joined by a bridge, a lone island beside them, a sandbank of three and a sandbank of three bridged to the pair, and stands on 4 points; Bob's layout is Alice's turned half round. It is Alice's turn. Each scoring move shows its points rising as "+N" while it plays, and the cards' points change as it lands:
    - Alice places E2, finishing the sandbank at D1 alone: "+1" rises from the island's middle (5 points). Her second tile on B8 finishes the sandbank bridged to her pair: "+3" (8 points).
    - Alice bridges B4 to D4 instead, joining her lone island to the pair: "+2" rises from the bridge's crown (6 points).
    - Bob then has the same three: F9 (+1), I3 (+3), or a bridge from I7 to G7 (+2).
    - Undo and history steps show no "+N".
- **Last turns.** Near the end of a close game (13–13 points, islands 7–6 to Alice), played by a simple bot. Alice (white) can no longer place two tiles, so she may build a bridge or pass:
    - Alice passes: her card says PASSED and Bob's LAST TURN, both fading in. Undo takes them off again.
    - Bob's last turn ends the game: the end panel shows the result and the cards say WINNER.
    - At the end each scoring network shows its points (10, 1, 1, 1 for Alice; 10, 3 for Bob). Hover or tap a number to light its network.
- **Swap.** Alice has opened with two white tiles at E5 and F6; it is Bob's turn, and the pie rule is on:
    - Bob taps Swap: each card's colour sweeps across, Bob's card turns white and Alice's red, and Alice (now red) plays next.
    - Bob places two red tiles instead: Swap is gone, and Alice (still white) plays next.
- **Second tile.** Alice (white) has a sandbank of three at C3, D3 and C4 and a lone tile at F2; Bob's tiles stand far off. It is Alice's turn:
    - E3 is hatched closed: a tile there would finish an island touching F2 at a corner. The other squares beside the sandbank, and its corners, are open.
    - Alice places D4, finishing an island ("+1"): all twelve squares round it close for her second tile. Undo reopens them.
- **Bridge directions.** Ten bridges and no islands: white's five in rows 1–5 and red's five mirrored top to bottom, so between them every direction a bridge can take (two straight, two diagonal, four knight's moves). It is Alice's turn. Look at each bridge's arch and shadow, then turn the board with the turn buttons and look again from each side.
- **Parallel bridges.** Alice (white) has bridged D3 to E5, with tiles at E3 beside D3 and at D5 and F5 beside E5. It is Alice's turn:
    - Alice taps E3: only F5 is offered. The bridge E3–F5 runs beside D3–E5, both spanning E4, and builds.
    - D5 is not offered from E3, as that bridge would cross D3–E5, and D5 offers no bridge at all.
- **Small board end.** Near the end of a greedy bot's game on the small board, 7–7 (islands 5–4 to Alice). Alice (white) can no longer place two tiles: one tile still fits, at H8, but not two.
    - A single tile would still fit at H8, but a turn needs two, so the prompt offers a bridge (F5 to E7 or F7, G5 to E7) or Pass.
    - Alice passes: Bob (red) has his last turn, with two tiles to place, and that ends the game.
- **Large board end.** Near the end on the 12 × 12 board, crowded with 90 tiles, 13–22 to Bob. No tile fits for Alice; she has ten bridges to choose from, or Pass. Check that the board stays quick to tap and reads clearly at this size, on the phone too.
    - Alice passes: Bob cannot place two tiles either, but may build one of five bridges or pass, which ends the game.
- **Scoring end.** Near the end on the small board, 2–2 (islands 2–2). Alice (white) cannot place two tiles:
    - Alice passes: PASSED and LAST TURN fade in on the cards.
    - Bob places C4 then A8, making an island: its "+1" rises, and as it fades each network's points fade in on the board (the cards count to Bob's total), ending the game.
- **Forced pass.** Alice (white) leads 18–7 and has no move left at all, neither two tiles nor a bridge. It is Bob's turn:
    - Bob places two tiles (J2 and J3, say): Alice passes at once, the history notes her pass on its own quiet line, her card says PASSED and Bob's LAST TURN, and Bob plays again.
    - Bob's last turn ends the game.
