# Prairie Railroads scenarios

The dev harness lists the JSON files in this folder under **Scenarios** (see [harness scenarios](../../../../docs/harness-scenarios.md)). Each is a game of random legal moves, or of the scripted player, played to a position, written by `src/lib/testing/scenarios.build.ts`. Write them again, after a change to the state or an action, with:

```bash
cd games/prairie-railroads-ui && pnpm exec vitest run --config vitest.scenarios.config.ts
```

Each one is the starting position of a verification scenario in [the UI contract](../../docs/ui-interaction-visual-contract.md); `tests/contract.spec.ts` (and `tests/phone.spec.ts` for scenario 17) opens it by name at 1280 px and on a 390 px phone.

| Scenario                                | Position                                                                                  | Contract scenario |
| --------------------------------------- | ----------------------------------------------------------------------------------------- | ----------------- |
| **Initial auction**                     | The first initial offering, with a bid and a pass, waiting on a seat that did not open it | 1                 |
| **Free first segment**                  | A new shareholder laying their railroad's free first segment, with a choice               | 2                 |
| **Choose a card**                       | A card choice with cards of more than one kind and the Draw deck                          | 3, 17             |
| **Choose a card without pay dividends** | A card choice with no Pay Dividends in hand                                               | 3                 |
| **Choose a card with the deck empty**   | A card choice with the Draw deck empty, many turns in                                     | 3, 15             |
| **Growth result**                       | A Construct Track whose roll grew its city, the player choosing which railroad builds     | 4                 |
| **Growth fallback**                     | A roll that found both its cities grown, the player choosing a city                       | 5, 14             |
| **Railroad choice**                     | A build with a choice of the player's railroads                                           | 6                 |
| **Build targets**                       | A build whose railroad may also make a Western Build                                      | 7                 |
| **Drawn construct track**               | A build from a drawn Construct Track                                                      | 8                 |
| **Double build**                        | A build through a lone railroad that may lay two segments                                 | 9                 |
| **Delegation**                          | A player handing the build to one of several railroads, one with tied controllers         | 10                |
| **Offer stock own card**                | A personal Offer Stock with treasury shares and the player's own to offer                 | 11                |
| **Offer stock drawn card**              | A drawn Offer Stock                                                                       | 12                |
| **Offer stock auction**                 | An Offer Stock auction of a treasury share, opened with a bid                             | 13                |
| **Own share auction**                   | An Offer Stock auction of a player's own share, opened with a bid                         | 13                |
| **Game end**                            | A finished game                                                                           | 16                |
| **Game end on a played card**           | A game ended by the eighth Pay Dividends played from a hand, so Undo can take it back     | 16                |
| **Game end out of cards**               | A game that ended with its turn player out of cards (started with no Draw deck)           | 16                |
| **Game end tied**                       | A game shared by the players tied on the most money (started at the last Pay Dividends)   | 16                |
| **Game called**                         | A game the players called at a card choice, with a declared winner                        | 16                |

Scenarios 18 (no rules text) and 19 (no animation) are checked in every scenario.
