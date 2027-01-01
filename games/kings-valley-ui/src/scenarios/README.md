# King's Valley scenarios

The dev harness lists these under **Scenarios**. Alice plays the Stag and Bob the Dragon; loading one again starts it over. Regenerate them with `node scripts/build-scenarios.mjs` after building `@tabletop/kings-valley`.

- **Into the valley.** Alice's king on C1 slides up its file and comes to rest in the valley, stopped by her own soldier on C4: she wins, and her king is crowned. Its diagonal runs on past the valley to E3.
- **Trap the king.** The Dragon's king sits in the A5 corner with A4 and B4 taken. Alice's soldier on E5 slides along the row to B5 and shuts it in: Bob's king cannot move as his turn begins, and Alice wins. Any other move leaves it a way out.
- **Boxed in.** Alice's king on A1 sits beside her soldiers on B1 and B2. Sliding A3 down to A2 boxes her own king in. The game plays on, and nothing Bob can move frees it, so whatever he plays she loses as her turn begins.
- **Moon push.** The Moon Labyrinth, with the Dragon's king in the A7 corner beside its soldiers on A6 and B7. Alice spends a moon to push the pillar on C6 to B6 and shuts it in. A push anywhere else plays on, one moon fewer.
- **Hex valley.** King's Valley Hex. Alice's king on C1 slides up its slant across C2 into the valley, stopped by the Dragon's soldier on C4. Its other slant runs on to E3.
- **Hex corners.** King's Valley Hex lined up in the corners. Alice's king in the A1 corner slides along the long line across B2 into the valley, stopped by the Dragon's soldier on D4.
- **Labyrinth midgame.** Fourteen seeded random moves on the Labyrinth: pieces among the pillar stones.
- **Midgame.** Twelve seeded random moves on the Classic board: a busy board for judging how the pieces stand among each other.
