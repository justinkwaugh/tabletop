# Wabash Cannonball scenarios

The dev harness lists the JSON files in this folder under **Scenarios** (see [harness scenarios](../../../../docs/harness-scenarios.md)). Each is a game of four scripted seats (Dana, Rhys, Ann and Tovah) played through the engine to a position, with every action that led to it, so Undo and the history work. `src/lib/testing/scenarios.build.ts` writes them; write them again, after a change to the state or an action, with:

```bash
cd games/wabash-cannonball-ui && pnpm exec vitest run --config vitest.scenarios.config.ts
```

`src/lib/model/scenarioFiles.spec.ts` checks each against the state validator, takes it back to its first action (the start the engine deals for that game and seed) and plays the players' actions again through the engine, which must reach the same position. `tests/scenarios.spec.ts` opens each in the harness.

| Scenario                           | Position                                                                                                                    |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Opening auction**                | The opening PA auction with a bid and a pass, waiting on a seat that did not open it                                        |
| **Shared city**                    | A Decision to choose, with four railroads in Harrisburg                                                                     |
| **Chicago and the wabash auction** | A railroad's first entry into Chicago: the Chicago Dividend paid, the Wabash auction opening                                |
| **General dividends**              | General Dividends just paid, Detroit stepping, the next player choosing a Decision                                          |
| **Expansion**                      | A railroad's expansion under way, the seat on the clock placing track                                                       |
| **Decision at end**                | Capitalization at End, the seat on the clock choosing one of the other two Decisions                                        |
| **Five shares to offer**           | A Decision to choose with Capitalization open and a share of every railroad to offer, the Wabash among them                 |
| **Five railroads to build**        | A Decision to choose with Expansion open and the seat on the clock holding a share of every railroad, the Wabash among them |
| **Game end track built**           | A finished game, ended with railroads out of track                                                                          |
| **Game end shares sold**           | A finished game, ended with railroads sold out                                                                              |
| **Game end development cubes**     | A finished game, ended with the development cubes running out                                                               |
| **Game end detroit developed**     | A finished game, ended with Detroit fully developed                                                                         |
