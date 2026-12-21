# UR, 1830 BC: rule questions and how the game settles them

Questions players raise about the rules, where the answer comes from, and what neither rulebook,
the designer's forum answers nor the FAQ settles, with the choice the game makes, so a later
ruling can be applied in one place. Thread numbers are BoardGameGeek forum threads for the game
(thing 2396).

## Settled questions the game encodes

"2e" is the second edition (2025) rulebook, by section.

| Question                                                                                   | Ruling                                                                                                                                                                                                                                                                                                          | Code                                                              | Spec                      |
| ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------- |
| Which rainy season ends the game after a revolution?                                       | The next one, which is the same round's: a revolution happens in the development phase, before that round's rains, and the revolting state works normally in them (2003 rules, Canal maintenance and revolutions, and Game end; 2e 5.5, 7)                                                                      | `model/rounds.ts` (`endReasons`), `actions/rain.ts` (RaisePrices) | `actions/rulings.spec.ts` |
| May a player who sold forest this phase still use Der?                                     | Yes: using Der is the turn's action, not buying a forest (designer, t3649958)                                                                                                                                                                                                                                   | `actions/settlement.ts` (UseDer), `model/land.ts` (`buyBlock`)    | `actions/rulings.spec.ts` |
| May several selling actions follow in one turn, each dropping the price up to three boxes? | Yes; the drop limit is per action (designer FAQ, t3305806)                                                                                                                                                                                                                                                      | `model/land.ts` (`priceAfterSale`)                                | `actions/rulings.spec.ts` |
| May a monarch forced to sell for a crew sell in several actions?                           | Yes, stopping once the crew is paid for (t3307762)                                                                                                                                                                                                                                                              | `model/development.ts` (`forcedSaleBlock`)                        | `actions/rulings.spec.ts` |
| Must a reservoir divide all its water at once?                                             | Yes, and it divides again whatever comes back (designer, t3210605)                                                                                                                                                                                                                                              | `model/water.ts` (`allocationProblem`, `returnWater`)             | `model/water.spec.ts`     |
| What happens to water a reservoir cannot place?                                            | It joins the main flow downstream (2003 rules and 2e 6.1)                                                                                                                                                                                                                                                       | `model/water.ts` (`returnWater`)                                  | `model/water.spec.ts`     |
| Must a waterwork send a pump water the pump cannot use?                                    | No. Excess water returns to the waterwork that sent it (2003 rules; 2e 6.1), so the game sends a pump only what it and the pumps beyond it can use, and the rest goes back at once; the land watered is the same. A pump dividing first leaves the land the water sent to the others needs (decided 2026-12-21) | `model/water.ts` (`usableWater`, `allocationProblem`)             | `model/water.spec.ts`     |
| How far does a pump reach, and may it cross a river?                                       | Its reach is counted in canals; no waterwork pumps into or across a river (2e 5.3.1.2, 6.1)                                                                                                                                                                                                                     | `model/water.ts` (`targetsFrom`)                                  |                           |
| Can a player who declines to bid in a nation's auction come back in?                       | No: declining drops them out of the auction (2e 3.2)                                                                                                                                                                                                                                                            | `actions/nations.ts` (DeclineNation)                              |                           |
| Do the Millennium (M) waterworks and crews run out?                                        | No: the era card table gives M as unlimited, eight cards provided (2003 rules)                                                                                                                                                                                                                                  | `model/technology.ts` (`availableEra`)                            |                           |
| How is an assimilation price agreed?                                                       | The state and the nation's owner agree on a price from half to twice the list price (2003 rules, 2e 5.6). The game asks it as an offer in that range, which the owning player accepts or refuses                                                                                                                | `actions/development.ts` (ProposeAssimilation, AnswerRequest)     |                           |

## Open questions and the choice made

1. **In what order do pumps that received water act?** "Not currently defined" (designer,
   t3210605). The monarch dividing the water lists the pumps, and they act in that order, the
   first listed first, each pump's water settled before the next acts. The order often decides
   which state irrigates land two pumps can reach; the dividing monarch's choice is kept on purpose
   (decided 2026-12-12). Code: `model/water.ts` (`applyAllocation`). Spec: `model/water.spec.ts`.
2. **Is ending a canal on another canal's dead end a junction?** The designer's answers conflict
   (section 4 of the notes). The game counts a junction only where a stretch ends on a river area
   or on land already joined to two or more areas, as the 2003 rules word it. Code:
   `model/canals.ts` (`needsJunction`).
3. **How many waterwork tokens has each state?** Neither rulebook says, though both forbid buying
   a waterwork a state has no token for. The game uses the mix every state has in the digital
   table version: 1 ×3, 2 ×6, 3 ×3, 4 ×5, 6 ×3, 8 ×3, M ×4. Code: `components/eras.ts`
   (`TOKENS_PER_STATE`).
4. **How many ownership markers has each player?** Neither rulebook gives a number, though the
   second edition forbids buying land without a marker left (4.3); players say 30 each, and the
   game uses that. Code: `components/setup.ts` (`OWNERSHIP_MARKERS`).
