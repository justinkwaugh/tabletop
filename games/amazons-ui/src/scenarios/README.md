# Amazons scenarios

The dev harness lists these under **Scenarios**. Alice plays White and Bob Black; loading one again starts it over. Regenerate them with `node scripts/build-scenarios.mjs` after building `@tabletop/amazons`.

- **Swap or move.** Alice has played D1–D7 and shot G7, and it is Bob's turn under the pie rule. Tap **Swap**: Bob now plays White and Alice, now Black, moves next. Undo takes the swap back and the prompt offers it again. Moving an amazon instead closes the swap for good.
- **Midgame.** Thirty seeded random turns from the Default setup: a busy board for judging how arrows and amazons stand among each other. Black's amazon on A7 is already shut in, so the room badges show.
- **One move left.** Bob's four amazons are boxed in along the top edge but for E10. Alice moves G1 to G8 and shoots E10: Bob cannot move and Alice wins. Any other shot leaves Bob that square.
- **Seal to win.** A wall of arrows along rank 6 parts the sides but for J6, and the game is set to end when sealed off. Alice moves J4 to J5 and shoots J6: the board is sealed with 46 squares to White and 36 to Black, and Alice wins at once. Any other turn plays on.
- **Sealed regions.** The board broken into regions, three of them White's alone: the territory wash, the player cards' counts and the room badges to read. Bob to move.
