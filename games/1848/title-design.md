# 1848: Australia — title design

Rules authority: the GMT Games rulebook (© 2021, `1848-RULES-FINAL.pdf`), whose text is saved in
`/workspace/artassets/1848/rules/rules.txt`, and the designers' rulings on the BoardGameGeek forums
(thing 32424, 140 threads), digested with thread ids in `/workspace/artassets/1848/bgg-rulings.md`.
Helmut Ohley alone answers for the GMT edition; GMT's Ken Kuhn relays his interim rulings. Where a
designer or GMT ruling contradicts the rulebook the ruling wins. The research engine (`g_1848`)
supplied hex coordinates, terrain and the colony borders, checked against photographs of the GMT
board (BGG images 9274111, 7071471, 9274115 in `/workspace/tmp/1848-board`).

Scope: the whole game for 3–6 players. Location ids are the board's printed coordinates, which number
each row's hexes one after another (Brisbane B10, Sydney F9), not the research engine's doubled ones.

## What makes 1848 different

| Mechanism                                                                                                                                                     | Rules                             | Family support                                                                                               |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Privates sold by falling price: buy any at its price, or cut one by £5 to its floor; pass only when owning one; all passing pays the owned privates           | §3.1, digest §2                   | New `DescendingSaleRules` opening                                                                            |
| Bank of England: ten presidentless shares priced by the loans it has lent, sold back to its charter, paying a phase minimum plus its stations' cities         | §5.4, §12.3.3, §12.4.2, digest §6 | `StockRules.presidentless`; title prices, payout and charter pool                                            |
| Loans from the BoE: one a turn from the first 3, five at most, 2 left (3 for each further loan of the turn), never repaid                                     | §5.6                              | `LoanRules` with new `lender`, `repaid: false` and a turn-aware `takeMove`                                   |
| Compulsory train purchase funded only by BoE loans, the president paying nothing                                                                              | §8.4                              | `TrainRules.borrowing` with `automaticBorrowing` and new `fallsShort`                                        |
| Receivership at the market's left column: compensation at par, the president liable, stations to the BoE, certificate limits fall, exports on the 2nd and 5th | §5.5, §5.4.4, digest §7, §9       | `zeroPriceClosure` with the title's closure; new station hand-over                                           |
| COM: two homes in Sydney and Adelaide, operating once the two are linked or the first 6 is bought                                                             | §5.3                              | Title operating order; `pendingHomes`                                                                        |
| Gauge changes at every colony border count as a stop worth nothing; a plus train may cross one more                                                           | §7.6, §8.2.3                      | New `RouteRules.countedCrossings`, `TrainDistance.extraCrossings`                                            |
| K-K bonus: £50 for each K city beyond the first on one route                                                                                                  | §10.4                             | New `RouteRevenuePolicy.stopCountBonus`                                                                      |
| The Ghan 2E: own station to Alice Springs, outside the train limit, never the required train                                                                  | §8.2.5, digest §11.3              | New `TrainDistance.endsOnly`; `endsRoutes` by train; `countsForLimit`, `satisfiesRequirement`, `limitReason` |
| Standard or plus trains; 8 or D with a 4 traded in for £300 off the first D                                                                                   | §8.2.1, §8.2.4                    | Depot variants, `exchangePrice`                                                                              |
| Two yellow lays or one upgrade from the first 3                                                                                                               | §7.4.2, §7.5.1                    | Title `allowance`                                                                                            |
| Tasmania tile: P3's extra lay, forced at the first 5                                                                                                          | §4.4                              | Private track terms; title forced placement                                                                  |

## Rulings and readings

- **Private sale.** A player buys any private at its current price, or cuts any one by £5 to its
  floor (start − £30; P1 to £0), or passes. They may pass if they own a private, or if every private
  is at its floor and someone owns one (digest §2, open question 1). When everyone passes in turn,
  the owned privates pay their income and the sale goes on. Priority goes to the player after the
  last buyer.
- **Bank of England.** Its price is the next value on its loan track: £70, then 80, 90 … 340 after
  each loan. Players may hold 60% of it, 70% with three players (Helmut, 2020). Its shares count for
  the certificate limit, are bought and sold at the price without moving it, go back to its charter,
  and follow the first-stock-round and sell-then-buy rules (open question 4). It pays from the bank,
  after the privates and before the companies; unsold shares pay nobody.
- **Loans.** A company takes at most one loan of its own choosing in an operating turn and at most
  five in all, from the first 3-train. The first loan of a turn moves its price two left and each
  further loan three (§5.6.2). Loans are counted for ever: the BoE keeps those of companies in
  receivership. Loans for a compulsory purchase ignore the one a turn and the five, but count toward
  the five afterwards, as on 18xx.games (user's ruling, 2026-12-01).
- **Compulsory purchase.** A company that owns no train but the 2E and has a route must buy one. It
  borrows only when it cannot pay for a train from its treasury at the bank, in the open market, or
  from another company of its director's, which it may buy for £1 (§8.3.7, Helmut 2009), so a
  director cannot choose the compulsory loans while such a train is there. Another director's train
  does not count, as its sale needs that director's agreement (user's ruling, 2026-12-01; 18xx.games
  checks neither). Then its president
  chooses any train the bank sells and it borrows until it can pay or its price reaches receivership;
  then the train is not bought (§8.4, open question 9, 18xx.games' reading). No loans left means
  receivership at once.
- **Receivership.** On reaching the left column the company pays every other player its par for
  each share; its president pays what it cannot from their cash, then sells shares without losing a
  directorship, then borrows from the bank without interest, repaid from their next income (§5.5.2–5.5.3). Its trains
  leave the game, its stations become the BoE's, and every player's certificate limit falls, the
  former president's by 2 more (3–4 players) or 1 (5–6). The second and fifth receiverships export
  the cheapest permanent train left in the bank, as if sold (GMT interim ruling, 2022). A player over
  a limit sells at their first stock turn (Helmut, 2022). A player's unpaid debt counts against them
  at the end.
- **COM.** It floats at 60% like the others but is skipped until, at its turn, Sydney's and
  Adelaide's cities are joined by track, stations ignored, or a 6 has been bought (§5.3.2–5.3.5). It
  receives its ten times par only then, at launch (§5.3.4). Its two free homes go down at its first turn, beside a full city if need be, moving in when an upgrade
  frees a space (Helmut, 2011).
- **Gauge.** Every colony border is a change of background on the board, so every one a route crosses
  counts as a stop worth nothing; a plus train may cross one more; a D any number; the 2E none.
- **The 2E's route** starts at one of the company's stations and ends at Alice Springs, paying those
  two and passing every city between, its company's other stations included (§8.2.5). It may not
  start beyond its station, as 18xx.games allows; the user ruled for the rulebook's reading
  (2026-12-01).
- **Off-boards, Perth included, end routes** (digest §12). Alice Springs' two hexes are one stop.
- **Zero revenue moves the price left** like a withhold (digest §10.1).
- **Selling.** None in the first stock round; at most five shares of a company in the bank pool; all
  of one company's shares sold in a turn are one sale and one step down (Helmut, 2025).
- **Train purchases between companies** from the first 3, in any order with the bank's (Orgler,
  2023): £1 or more between companies of one president, face value otherwise.
- **The game ends** at the end of the operating set in which the bank breaks, a price reaches £450,
  the BoE lends its 16th loan or a fifth company enters receivership; one more full set when the bank
  breaks in a stock round.

## Family additions

Surveyed against the research catalogue (`/workspace/research/18xx-2026-09-08`): auction, loan,
receivership, route-distance and revenue-bonus traits. Only 1848 sells its opening lots purely at
falling prices (18EU's and 1867's Dutch elements are fallbacks inside ascending auctions, already
covered by `SelectionAuctionRules.allPassDiscount`); the sale still lives with the family's other
openings so its state, actions and panel follow theirs.

- **The descending sale** (`DescendingSaleRules`, state `descendingSale`, machine state
  `DescendingSale`; actions `BuyLotAtPrice`, `LowerLotPrice`, `PassDescendingSale` and the system's
  `ResolveDescendingSale`): any lot at its price, or one lowered a step to its floor; owners pass;
  everyone passing pays the sold lots' income.
- **Counted crossings** (`RouteRules.countedCrossings`, `TrainDistance.extraCrossings`). A route's
  trace records the hex sides it crosses; a title names the sides that count toward a train's
  distance as stops worth nothing and the trains that count them. The autorouter charges them as
  distance on its arcs (half-width counts keep its connection record the same size) and caps a
  train's real stops where it may cross extra sides, as for extra towns.
- **A bonus by the number of listed stops on one route** (`RouteRevenuePolicy.stopCountBonus`),
  in route scoring and the solver (scored per route, its largest step added to each listed stop's
  bound).
- **Required locations** (`RouteRules.requiredLocations`): every route of a train must call at
  one, checked in route evaluation and natively by the solver (`required_stops`).
- **A train that calls only at its route's ends** (`TrainDistance.endsOnly`): every stop between
  is passed, uncounted and unpaid, and its company's station must be one of its ends. Where its
  routes may end is `RouteRules.endsRoutes`, now given the train. The solver takes both per train
  (`ends_only`, `ends`), so the 2E is routed in the one joint search with the company's other
  trains, kept off their track, and proven best when that search completes.
- **Borrowing that may fall short** (`TrainRules.borrowing.fallsShort`): a train the loans may not
  raise can still be chosen; `BuyTrain` borrows until the company can pay, its loans run out or its
  price reaches zero, and in the last two cases records `unfunded` and buys nothing. Automatic
  borrowing now always stops at a zero price, and `AutomaticBorrowing.forecast` says where borrowing
  would leave a company; the shared train panel shows it under each bank train.
- **Loans from a company that never come back** (`LoanRules.lender`, `lenderMove`, `neverRepaid`,
  and a `takeMove` that depends on the loans already taken this turn). `LoanRecord` records the
  lender's move. Without repayment there is no loan step; loans are taken at any point of the turn
  and a loan that reaches a zero price closes the company at once.
- **Payments as each operating round starts** (`OperatingRules.roundStartPayments`, recorded as
  `StartOperatingRound` metadata `roundPayments`), for the Bank of England's dividend.
- **A home beside a full city** (`HomeStation.besideWhenFull`).
- **Presidentless shares in a cash crisis**: `CashCrisisRules` takes `presidentless` so a crisis
  can sell Bank of England shares.
- **The consecutive hex numbering** of a board like 1848's (`ConsecutiveHexNumbers`).
- **Tiles 235, 239 and 240** join the standard catalogue.

Every other 18xx title's runtime-contract fixture changed additively: the loan record and the
operating round start gained optional metadata, which changes the digests of `TakeLoan`, `LayTile`,
`BuyTrain`, `StartOperatingRound` and the actions that embed them.

## Title modules

- The Bank of England is a started company of kind `bank` with ten presidentless shares in its own
  charter pool and a marker on a row of its own: the market chart holds its loan track apart from
  the other rows, so it moves only right, by loans.
- Receivership is the family's zero-price closure with the title's closure: compensation (from the
  treasury, then the director's cash, the bank advancing the rest, owed by the director through the
  family cash crisis, its remainder a player loan via the crisis's insolvency), stations handed to the BoE, the receivership
  recorded for certificate limits, an export owed, and the Tasmania tile owed by its director.
  `SettleReceivership` then exports between companies and the forced placement follows.
- Player debts (`playerLoans`, interest-free) are repaid by the system (`RepayDebt`) from the
  debtor's cash at the next turn boundary and count against final wealth.
- The 2E's Ghan discount is a variant train definition (`2E-P4`, £100) offered only to a company
  that may use the power, so using it is a choice; buying it uses the power.
- The COM is left out of the operating order until it may operate, then admitted to the round under
  way if its turn by price is still to come. It floats with nothing in its treasury; the system's
  `LaunchCommonwealth` pays its capital between companies once it is launched.
- The compulsory purchase is the family's `BuyTrain` with the title's `TrainRules.borrowing`: allowed
  for a bank train only while no train is affordable from the treasury, its loans falling short at
  the receivership column, where `fallsShort` sends the company there with no loans left.
- The Tasmania tile is placed by the title's `PlaceTasmania` (voluntarily beside the build, or forced
  in `PlacingTasmania`), as the family lays no tile on a fixed hex; the family's rule that track may
  only point into a fixed hex where its track meets gives §7.4.7.
