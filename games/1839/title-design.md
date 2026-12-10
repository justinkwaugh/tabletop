# 1839 — title design

Rules authority: J C Lawrence's English rules, version 0.1-174-g3e9a6d4 (2026-11-26), and the
components published beside them (<https://kanga.nu/~claw/1839/>, CC BY-NC-SA 4.0). Copies and
extracted text are in `/workspace/artassets/1839` (`1839-Rules.pdf`, `rules-clean.txt`,
`1839-Papers.xxp` for colors). 1839 is a prototype, implemented nowhere else; the owner can ask the
designer, so a silent or doubtful rule is listed under _Questions for the designer_ with the reading
built meanwhile.

Scope: the whole game for 2–4 players. Location ids are the board's printed coordinates (Amsterdam
G10): a letter per row and a number per half column, as in 1848's research engine.

## What makes 1839 different

| Mechanism                                                                                                                                                                        | Rules        | Support                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------- |
| Privates sold at falling prices, two acts a turn: buy, or lower one by ƒ20                                                                                                       | §6           | `DescendingSaleRules` with `turnActs` and `SaleTurnFields`                      |
| Two one-row markets, Local ƒ10–65 and Major ƒ40–300; majors operate first                                                                                                        | §8.2, §13    | Title chart of two rows; title operating order                                  |
| Sixteen companies: eight majors with two printed homes, eight locals whose director reserves two home hexes, paying twice their revenue at flotation                             | §7.5, §14.3  | `StartHomes` with two hexes; `hexReservations`; title home fee                  |
| Shares from IPO, pool or (once the IPO is empty) the treasury at the market price; ten times the price on floating at 60%                                                        | §7.3, §7.5   | Title stock and company rules                                                   |
| Directors redeem shares as they are sold, or from the pool on their turn; a redeemed sale does not move the price                                                                | §7.2, §7.4   | New family `soldShareRedemption`                                                |
| Pass order, two number-card colors                                                                                                                                               | §7.1         | `passing: 'pass-order'`                                                         |
| A company's first operating turn starts by buying the next train: majors at cost, locals free, until gray                                                                        | §8.3         | Title step before track                                                         |
| Half dividends before blue, full dividends from blue                                                                                                                             | §8.3.4       | Title earnings                                                                  |
| Voluntary nationalization as the first train of each rank from dark green is bought: nothing is paid, stations become the government's                                           | §14.3.4      | Title decision round between companies                                          |
| Government stations block majors, never locals, and any placement may replace one                                                                                                | §14.4        | Stations of company `NS`; `RailwayMap.replaceableCompanyIds`                    |
| Station swaps with another company by agreement                                                                                                                                  | §8.3.2.3     | Title action and consent state                                                  |
| Red barriers close hex sides until light red                                                                                                                                     | §12, §15.3.1 | Border kind `barrier`; tile-set variant `open` omits it                         |
| Off-boards use none of a train's distance; every route calls at two cities or towns; stops are counted once by a company's trains, off-boards and R trains excepted              | §8.3.3, §16  | `uncounted` off-boards, `minimumCitiesAndTowns`, fleet `payOnce` with `repeats` |
| Ruhrgebied pays the larger of the best stop its train counts and twice the other off-board                                                                                       | §12, §16.2   | Fleet `matchedEnds`                                                             |
| P trains call at one off-board; R trains run once before they rust; 2× trains are two in one certificate; L and M trains                                                         | §16.3        | `offboardLimit`; rust timing; `trainsPerCertificate`; `limitReason`             |
| Yellow and brown privates become 40% of a new local at ƒ25                                                                                                                       | §14.2.3      | Title decision after the buying company's turn                                  |
| Kabinet-Rochussen moves a station; Diepenbrock gives its owner a train to assign; Crédit Mobilier pays ƒ800 and becomes a ƒ100 charge; the Koninklijke Fabriek grows ƒ20 a round | §14.2.3      | Title actions and state                                                         |
| Bankruptcy or concession nationalizes the player's companies, sells the rest, and discards trains                                                                                | §9           | `EliminationRules`                                                              |

## Rulings and readings

- **Private sale (§6).** Each turn has two acts, each a purchase or a ƒ20 cut; a private cut this
  turn cannot be bought this turn. A private that stood at ƒ0 as the turn began is bought, for
  nothing, before anything else. No cut is allowed when no other player could afford any remaining
  private as the turn began and the active player can afford one they have not cut this turn. Prices
  stop at ƒ0 (auction sheet). The turn ends after its second act or when nothing is left. Seats then
  follow ascending cash, ties keeping their order.
- **Brown privates** bring 30% of their company, parred at once on the major market at prices that
  all differ. J J Beijnes brings 10% of August Borsig's company, Stork 20% of Albert Voombergh's.
- **Number cards (§7.1).** Passing takes the lowest free card; acting gives it back and the later
  cards close up. The order of the cards is the next round's order.
- **Sales (§7.2).** Not in the first stock round; any number to the pool. A company that has not
  completed an operating turn since it floated sells one space to the left (the designer: its own
  turn, not the whole round). Each share not
  redeemed moves the price left once. Company by company, in the order sold, the director after the
  sale may redeem all that company's shares just sold, at the current price, if the treasury can
  pay; it is not their action. A company may redeem its own shares sold to pay for its train (the
  designer: nothing prevents it short of a bankruptcy).
- **Buying (§7.3).** One certificate a turn, at the price, up to 60%. Treasury shares only when the
  IPO holds none. A company sold this round cannot be bought.
- **Floating (§7.5)** as no more than 40% is in the IPO, at once, with ten times the current price.
- **Operating order (§8.2)**: majors then locals, dearest first, the first to arrive first.
- **Dividends (§8.3.4).** Half: the treasury takes half rounded down to ƒ10 and each share a
  twentieth rounded up. Pool and treasury shares pay the treasury; IPO shares nothing.
- **Price moves (§13.2, designer's wording 2026-12-10)**: "if ten times the dividend paid per share"
  reaches the price it moves right, twice at double; otherwise left, twice without a train. Shares
  in the IPO make no difference, and a half dividend's treasury half does not count.
- **Confirmed by the designer (2026-12-10)** as built: Kabinet-Rochussen pays ƒ30; Rijssen is F19;
  one printed value on B17, F13 and the LOO tiles is each stop's; Breda's city is worth nothing
  until a tile is laid; the auction floor (prices stop at ƒ0, one private cut twice in a turn, a ƒ0
  private bought first); Roosendaal's ƒ80 replaces a second lay's ƒ20 and the company may still lay
  another tile; the Koninklijke Fabriek counts the director of a parred, unfloated company; purple is
  one rank, so only the first purple train bought lets companies nationalize; obsolete R trains
  waiting for their run may be sold to another company.
- **Home fees (§7.5, the designer 2026-12-10)**: raising a local's home fee, even in a stock round,
  the director may not sell so as to pass on that local's directorship, as for the operating company
  (§8.4.1). The designer is rewording the rule.
- **Swaps (§8.3.2.3, the designer 2026-12-10)**: no swap may leave all the company's stations on
  the map in one hex, so a company with one station there cannot swap it; it must keep a station to
  run from. Another company can still be left with one, by a swap and a government station.
- **NCS in Amsterdam (§12, the designer 2026-12-10)** holds the printed city at the lower right,
  with track to the edge (a printed map reservation, so a city `stationReservations` entry that
  follows its city through upgrades and keeps a space on a gray tile); another company tokening
  Amsterdam takes the other city. Games begun before this (logic 0.3.0) stored NCS's Amsterdam home
  as a hex reservation; `upgradeStoredState1839` reads it as the city reservation while Amsterdam
  is still printed and its city free, so the next Action stores it (Discord 1580442439250878576).
- **Ruhrgebied (§16.2, the designer 2026-12-10)** is worth the best stop its own train counts: a
  stop another train counts is worth nothing to it, R trains excepted. Runs that share a stop give
  it to whichever train earns the most (`FleetRules.matchedEnds`; the solver lists a route once for
  each shared stop its Ruhrgebied may be worth).
- **Track (§8.3.1)**: a lay or upgrade free, a second for ƒ20, one upgrade at most. A tile need only
  touch the network. The big cities cost ƒ80 an upgrade, which their tiles below gray print
  (`upgradeCost`). An upgrade to fewer city circles keeps every company station and reserved
  home; government stations without a circle go back to the supply (§15.3.2).
- **Stations (§8.3.2)**: one a round, ƒ80, replacing a government station if wanted.
- **Trains (§8.3.5).** Limit 3 in every phase. A trainless company buys the next rank from the bank.
- **Nationalization (§14.3.4)**: after the company that bought the first train of a rank from dark
  green, each company still owning a train may nationalize, in operating order. A director who did
  cannot buy a director's certificate from the IPO in the next stock round.
- **End (§10).** A price of ƒ300 at the end of a stock round at once, in an operating round at its
  end; otherwise after the first full operating set in purple.

- **Emergency money (§8.4.1).** The treasury pays first, then the director. Treasury shares may be
  sold before the director's own in the train step or before a fee is paid; in train funding they
  are issued last, and a debt leaves them to the director's choice. Bankruptcy comes only with
  nothing left to sell. The director of the operating company may not be lost in a sale for its
  train; a local's home fee protects no directorship.
- **Roosendaal - Vlissingen** closes as the station step after its tile ends, its station placed or
  not.
- **Kabinet-Rochussen (§14.2.3.2.1).** Its owner moves a station of any company in that company's
  station step, before anything is placed there; the director agrees, unless the owner is the
  director. An owner cannot be watching for another director's step, so they ask ahead, in turn or
  not, naming the company (`RequestKabinet`, one standing request, changed or withdrawn at will).
  Play pauses for them at the start of that company's next station step, or at once if the step is
  under way with nothing yet placed. They move a station (`MoveStation`, proposed to the director)
  or pass (`PassKabinet`), and the request ends either way. It ends unused
  (`DropKabinetRequest`) if no station could move there, the private closed or changed hands, or
  the owner came to direct the company; and with the owner, or the company, leaving the game.
- **Diepenbrock's train** is given at any time: on the owner's stock turn or operating step
  (`GiveTrain`), or on another's (`GiveTrainOutOfTurn`, sequenced), though not while money is
  being raised nor in a decision play stops for other than nationalization. Another director
  takes or declines it, and play goes on where it was. A company is asked to nationalize if it
  has a train or its director holds this one; one given the train as companies decide joins
  them, in operating order or next where its place has passed (§14.3.4.1). The train leaves the game with the player it was made for, whether
  they still hold it or gave it to a company, theirs or another's (§9, §14.2.3.2.2).
- **Concession (§9)** is open at any moment, on the player's turn (`Concede`) or another's
  (`ConcedeOutOfTurn`, sequenced), and takes effect at once: whatever the player was part of (a
  proposal, a gift, an offer, a pending par, their company's turn) ends, and play goes on from the
  same state. The other players' privates and locals settle between companies.
- **Best run (§8.3.3).** The table's solver offers the best run; a director may run less, as in every
  18xx title here.

## Family additions

- `DescendingSaleRules.turnActs`, `firstRoundOrder`, and `SaleTurnFields`.
- `SoldShareRedemption` (`libs/18xx/src/stock/soldShareRedemption.ts`) with `SoldShareActions`,
  `SoldShareDecision` and `PoolRedemption` in `18xx-ui`.
- `StartChoice.locations`: a start choice made of hexes picked on the map.
- Border kind `barrier`; `RailwayMap` `replaceableCompanyIds` for stations others may replace.
- Trains: `offboardLimit`, `trainsPerCertificate`, `TrainRules.rustsAfterRun`,
  `TransferRules.tradesObsoleteTrains`.
- Routes: `RouteRules.stationServes`, fleet `repeats` and `matchedEnds`, solved by the autorouter
  (wire protocol 13).
- `TrainFundingRules.issuesLast`; `PrivatePowers` `freeTerrainLocationIds`.
- `PrivateCatalog.closureEffects` closes a private in its own phase even before the general one.
- `GameTable` brings the Board tab forward for a map choice where no Map tab is open.
- `EighteenXXTitleRules.everyStateActions`: sets of a title's Actions open in every machine state
  but `GameOver`, the first set owning an Action taking it (concession, the Kabinet-Rochussen's
  request, Diepenbrock's gift off turn).
- `EarningsRules.roundDividend` receives the choice and the whole revenue, for 1839's half-dividend
  of a twentieth of the revenue whatever the treasury kept (§8.3.4).
- The descending sale's "others could buy" counts only players still in the turn order.
- `18xx-ui`: `TitlePresentation` `marketSections`, `privateIncomeShown`, `privateOffSale`,
  `playerLeftStatus` and `privateColors`; `MapViewDefinition.watermark` (`maps/watermark.ts`);
  `TileLayout.upgradeCostInCorner` and `upgradeCostText` `prefix`/`fontSize`; `signedMoney`;
  `HeldHomeHexes`, home hexes held on the map until the state recording them is published; private
  description text in `privates/descriptionText.ts`.

### Across the researched titles

Surveyed in the variation and trait catalogs (`/workspace/research/18xx-2026-09-08`):

- **Every-state Actions.** The catalogs record no other title with a player conceding (their
  "concessions" are company charters); out-of-turn private powers (1889's Dôgo and ferry, 1828's Mohawk) already use ADR 0009's sequenced Actions in their
  own states. The hook takes a list so a title can open several independent sets without a
  combinator; a title with none is unchanged.
- **Half dividends.** 1846 and the 18xx titles with a half payout split the revenue, the treasury's
  half rounded and the rest to holders, which the existing amount covers; Northern Italy has none.
  1839 alone pays both independently from the bank, so the extra argument is optional to read.
- **Negative private income.** The trait catalog records negative income only as companies closing
  before it would be paid, not a private that charges its owner, so `privateIncomeShown` stays a
  title hook rather than a rule.
- **Printed upgrade costs.** `TileFace.upgradeCost` was on main; corner placement and the currency
  prefix serve any title printing a cost on a tile, and default off.
- **Watermark.** Presentation only, for any title still being tried with its designer.

## Questions for the designer

Each is built as stated until answered.

1. **Bankrupt players' forced sales (§9)**: the order is market order, dearest first (built). A
   player conceding in the first stock round still sells their shares (built).
2. **Kabinet within a hex**: may a station move to another city of its own hex (built: yes)?
3. **Half dividends (§8.3.4)**: the bank pays the treasury half the revenue rounded down to ƒ10 and
   each share a twentieth of it rounded up, separately, so the total can exceed the revenue (ƒ145:
   ƒ70 + ƒ80). Intended (built: as written)?
