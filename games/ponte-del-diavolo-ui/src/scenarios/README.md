# Ponte del Diavolo scenarios

The dev harness lists these under **Scenarios**. Alice plays first, so white, and Bob red, on the 10 board; loading one again starts it over. Regenerate them with `node scripts/build-scenarios.mjs` after building `@tabletop/ponte-del-diavolo`.

- **Scoring chances.** Each side has two islands joined by a bridge, a lone island beside them, a sandbank of three and a sandbank of three bridged to the pair, and stands on 4 points; Bob's layout is Alice's turned half round. It is Alice's turn. Each scoring move shows its points rising as "+N" while it plays, and the cards' points change as it lands:
    - Alice places E2, finishing the sandbank at D1 alone: "+1" rises from the island's middle (5 points). Her second tile on B8 finishes the sandbank bridged to her pair: "+3" (8 points).
    - Alice bridges B4 to D4 instead, joining her lone island to the pair: "+2" rises from the bridge's crown (6 points).
    - Bob then has the same three: F9 (+1), I3 (+3), or a bridge from I7 to G7 (+2).
    - Undo and history steps show no "+N".
- **Last turns.** Near the end of a close game (13–13 points, islands 7–6 to Alice), played by a simple bot. Alice (white) can no longer place two tiles, so she may build a bridge or pass:
    - Alice passes: her card says PASSED and Bob's LAST TURN, both fading in. Undo puts PLAYING back on Alice's card.
    - Bob's last turn ends the game: the end panel shows the result and the cards say WINNER.
    - At the end each scoring network shows its points (10, 1, 1, 1 for Alice; 10, 3 for Bob). Hover or tap a number to light its network.
