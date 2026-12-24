# Harness scenarios

Every file is written by `scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs [slug …]`). Each is the first position in a run of bot games to
show what its name says. The actions that led there come with it, so Undo and the history work. The
last three are set up by hand instead, as bots seldom reach them.
Regenerate them all whenever the shape of the state or of an action changes.

The file names give the menu names: `mid-game.json` is "Mid game". Every game has four players
unless its name says otherwise.

| Scenario                      | Try, and see                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------- |
| Choosing loyalties            | Each player chooses in turn, unseen by the others; the last choice declares them all           |
| First turn                    | Empty tableaus and a full market                                                               |
| Mid game                      | Buy, play, discard and use cards; a full tableau and hand                                      |
| Five players, Two players     | The longest and the shortest tables                                                            |
| Campaign                      | March with some of the armies, choose an empire to attack, strike what a spy there has exposed |
| Travel                        | Move spies along the ring of tableaus, and onto the bands of Patriots and Prizes               |
| Counter espionage             | Remove enemy spies from two or more cards                                                      |
| Bribe                         | Take a card with a spy on it, to either end of the tableau                                     |
| Assassinate                   | Discard a card, or keep it as a Loyalty Prize                                                  |
| Tax, Commerce, Gifts          | Take rupees from players and the market; buy influence or give rupees away                     |
| Last rupee                    | Give a gift or assassinate, and choose which of two level market cards takes the last rupee    |
| Toll for a card               | Play a card where others have tribes: pay them, or ask them to take less                       |
| Building roads                | Press the open connections of a card just played                                               |
| No cubes left                 | With all ten cubes in play, choose which one moves                                             |
| Leveraged debt                | Give up cubes or cards for the rupees owed                                                     |
| Overthrown                    | Choose the political card a lost region costs                                                  |
| Two discards                  | Take the rupee they earn                                                                       |
| Purge                         | Keep one card of each kind after a failed Topple                                               |
| Hand limit                    | After a purge, keep a hand over its size or discard from it                                    |
| Tableau limit                 | Discard down to it at the end of a turn                                                        |
| Asked for a card              | Agree, or refuse with or without a price                                                       |
| Counter offer                 | Accept the price another player named, in the prompt or on the card's sheet                    |
| Topple would win / would fail | Open the Topple in the market, and the empires' strength from the strip over the map           |
| After a failed topple         | Step back in History to the newspaper                                                          |
| Game end                      | An empire is supreme                                                                           |
| Game end on stars             | The fourth Topple fails, and military stars decide                                             |
| Nation building, and its end  | Three players for victory points                                                               |
| Wazirs                        | Consolidate, or change the regime, with a Wazir and a card of the tableau                      |
| Wazir without cubes           | Choose the cube that moves for a unit just bought                                              |
| Badal tokens                  | Spend a token for one more star in a campaign                                                  |
| Khyber knives                 | Headlines and Capabilities in the market, reserves in the strip over the map                   |
| Units to remove               | Choose the units a Headline takes off the map                                                  |
| Half a hand                   | Discard half a hand for Confidence Failure                                                     |
| Armies for Persia             | Place up to three armies as the ruler of Persia                                                |
| Terror tactics                | Send a spy home and remove two rupees from the game                                            |
| Capabilities                  | Use five Capabilities, pay for the Koh-i-Noor or leave a standing order to pay                 |
| Supply raid                   | Stop a campaign for two rupees or let it happen; change when the game asks                     |
| Man on the inside             | Stop an assassination by taking home a spy, pressed on its card or named in the prompt         |
