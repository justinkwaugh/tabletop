# Streetcar Suburb scenarios

The dev harness lists these under **Scenarios**. Alice draws the red lines and Bob the purple; loading one again starts it over. Each but Midgame, Town underway and Finished game is a position seeded play reached, found by `node scripts/build-scenarios.mjs` (build `@tabletop/streetcar-suburb` first), which prints what each holds. Rebuild them after any change to State.

- **Midgame.** The first 18 turns of the Finished game, Alice to play: buildings up, settled houses round them, and both players' lines growing as they do in a real game, with its history to step back through. For judging the whole table.
- **Town underway.** Alice to play, 18 turns into a real game between two highly rated players on Abstract Play, with its history: thirteen houses still to take among settled houses and buildings of every height, all four colours in each. For seeing every kind of piece at once; the cover is shot from it.
- **Building boom.** Alice to play. Taking the black house on F5 raises three buildings at once: two yellow cubes on F4, two on F5 itself, and three on G5. Taking B7 raises two, most others one.
- **Last house.** Bob to play, with only the black house on H1 left to take. He lays his lines and takes it, two black cubes go up on G2, and the game ends.
- **One ends it.** Bob to play with two houses left to take. Taking the yellow house on H5 raises two black cubes on G6 and plays on with H4 still free; taking the black house on H4 raises buildings on H3 and H4 that settle H5, and the game ends.
- **Tall blocks.** Bob to play, with three-storey yellow blocks standing on F4 and F5, the tallest pieces the town has, among both players' lines. For judging how they stand over the streets and lines behind them. Taking the house on H4 raises another three-storey yellow block on G5, and a black one of one storey on H3.
- **Dead end.** Alice to play. Laying her line along B1W leaves no street from either end she may take, so the turn goes on to her house with one line.
- **Finished game.** A whole game, ended as one photographed on the published board: Bob's purple wins 83 to 73, no house left to take, with buildings of every height and both players' lines right across the town. Its history steps back through all 28 turns, one legal order of play that ends in the photo.
