# 1880 Romania — title design

Rules authority: the English rulebook (Leonhard Orgler, February 2026) and its rules supplement,
saved with text copies in `/workspace/artassets/1880-romania` (`rules-en.pdf`, `rules.txt`,
`rules-supplement.pdf`, `supplement.txt`, page images in `pages/`). Section numbers below are the
rulebook's. Rulings from the BoardGameGeek forums (thing 458806, all 30 threads) are collected in
`/workspace/artassets/1880-romania/rulings.md` (R1–R19); the designer posts as `Lonny`. Photos of
the published board and market are in `/workspace/artassets/1880-romania/bgg-images`. The
research engine (`g_1880_romania`, current master copied to
`/workspace/artassets/1880-romania/18xx-games-src`) supplied hex coordinates, edges, terrain and
tile track, checked against the rulebook's tile overview (p. 18) and the board photos; map
discrepancies are in `/workspace/tmp/1880-romania/map-notes.md`.

Scope: the base game for 3–6 players and the variants of §XI: Transylvania (2 players), Regatul
României (2–3) and Amira (2, with a third player the rules run). See "Variants" below.

## What 1880 Romania shares with 1880: China

The rules are 1880's with a shorter train roster, a smaller map and different privates. The
mechanisms the two titles share were lifted from `games/1880` into the 18xx family, parameterized
by each title's data, so both titles use one implementation:

| Mechanism                                                                                                                                                       | Family module                                | 1880                                             | Romania                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------ | -------------------------------------------------------------------------- |
| Foreign investors: chosen free, lease the train on sale, one tile, withhold; reserved share; merger with its company                                            | `foreignInvestors/foreignInvestors.ts`       | until B3                                         | until the end of B1 (§VII.1)                                               |
| Director's certificate size, building permits, par rows, half capital, reserved shares, float by phase, sales less a fee, communism, emergency loans, valuation | `permitCompanies/permitCompanies.ts`         | float 20/30/40/60 at A/B1/B3/C2; communism B3–C1 | float 20/30/40/60 at A/B/C/D; communism B2–C1 (§VI.6, §VIII.4)             |
| Train marker, export of unbought trains, last-of-kind stock rounds, final three rounds                                                                          | `trains/trainMarker.ts`                      | last 8; 2R, 8E, 10 bring no stock round          | last 6E; 2R, 8, 8E bring none (see owner questions)                        |
| A private exchanged for a train, forced at a phase                                                                                                              | `privates/trainPrivate.ts`                   | Rocket of China, voluntary too; room made first  | Electroputere, forced only; over-limit trains discarded after (§II.3.1 P7) |
| Home placed as the floating stock round ends, a choice of a hex's two cities                                                                                    | `stations/reservedHomes.ts`                  | QSR, SCR                                         | VRL (§VII.3.4)                                                             |
| Reseating by cash after the auction                                                                                                                             | `auctions/selectionAuction.ts` `seatsByCash` | §V                                               | §V.1                                                                       |
| Medium cities and double medium cities                                                                                                                          | `tiles/boomtowns.ts`                         | §X                                               | §VII.3.1                                                                   |
| 1880's own tile definitions (`1880:<number>`, ids unchanged)                                                                                                    | `tiles/eighteenEightyCatalog.ts`             | all                                              | the shared ones                                                            |

China keeps its action types and stored state fields (`parSlots`, `permits`, `lastEightRound`,
`trainMarker`, `fullyCapitalized`, `investorMerger`, `removedInvestorIds`, `rocketExchanger`);
its runtime contract is unchanged apart from the selection auction addition below, and its
specs and whole bot games pass.

UI: the investor choice and merger panels, the forced train exchange, the board's operating
order list, the investors' flag discs, their history rows, the permit-company card facts and the
session's investor choices and debt repayment (`ForeignInvestorModule`) moved
to `@tabletop/18xx-ui` (`foreignInvestors/`, `table/OperatingOrderList.svelte`,
`privates/TrainPrivateExchange.svelte`); 1880 China's UI uses them.

## Family additions

- **Drawn award** (`SelectionAuctionRules.allPassDraw`): when every player passes on the lot, it
  goes free to a player drawn at random as the resolution settles (§V.1, P1). The recorded
  resolution is an award with `drawn: true`. This changed the `ResolveSelectionAuction` digest of
  every selection-auction title (1817, 1861, 1867, 1880, 18RoyalGorge, 18USA), whose fixtures
  were regenerated; their next logic release is a major.
- **Political borders** (map border kind `political`, `TrackRules.crossesPoliticalBorder`): new
  track to such a side needs the title's permission (§VII.3.1).
- **Location markers follow node mappings**: a marker standing on one stop of a hex moves with
  it when the hex is upgraded (P4 on one town of a double town).
- **Ports counted with towns** (`TileNode.countsAsTown` on a city or off-board, `countsWithTowns`):
  plus trains count Romania's blue Black Sea ports, Odesa and Marea Neagră (a city for F3's
  token), with their towns (§II.1, §VII.3.5.1); route evaluation and the autorouter both read it.
- **Standard tiles** 401, 447, 405, 497, 494, 123a; 1880's own tiles and medium cities moved to
  the family (see above).
- **Buying on after an export without a phase change**: a company declining when the last
  unbought train leaves, starting no phase and bringing no stock round, stays in its train step
  (the family dropped it out of its turn).

## Map

From 18xx.games' hexes, checked against the board photos; the details and crops are in
`/workspace/tmp/1880-romania/map-notes.md`. I7 Drobeta-Turnu Severin is a Danube harbor (its
anchor is on the board and the rulebook's p. 17 map; 18xx.games omits it). Names follow the board,
correcting "Girgiu" and "Targu Mureș". Bucharest is printed with two cities and their track;
its first tile is L148, so a company's first lay goes to its home hex until a tile is there,
printed track or not. Tile counts follow the overview (p. 18), whose labels misprint #19, 8858a,
8866 and 887; L155 is the Amira variant's red Sibiu tile, printed on that board (see Variants).

## Rulings followed

- Borders: closed in phase A except to companies of P2's owner; where such track has crossed, any
  company may build on the far side; ignored from phase B (§VII.3.1). P2 pays Ł20 for each
  connection completed across the border by any company until B2 (R2).
- P1: closed in any of its owner's turns, for Ł20 to the owner or Ł40 to one of their companies
  (R17), including the train step.
- P3 two mountain symbols (Ł20) off for the owner's companies, investors included; the TR one
  (Ł10); both may apply. Investors pay terrain (R10).
- P4: its token goes on a city or town of a Danube harbor, one town of a double town (R9); +Ł10
  there for every company its owner directs, investors included.
- P5: the tender is assigned for good to one of the owner's floated share companies; each run
  the director may attach it to a train, which may visit one more town (R13). It counts toward no
  limit, never rusts, cannot be sold between companies, and does not meet the train obligation.
- P6: building rights for AB, BC or CD added to one of the owner's floated share companies.
- P7: exchanged for one of the five 3+3-trains as the first is bought or exported (R15), to a
  company of its owner (R16); when exported, one is kept for it.
- P8: TR's 20% director's certificate with ABC rights; par from any free row, set at once (R6).
  P8 is the last private sold, so the par is set before the investors are chosen.
- Investor's reserved share comes from the five on sale (R7).
- Market income bonus as 1880 China (R14, rules supplement §VII.3.6.1).
- Privates never pay again after communism (R1).
- Trains may be bought from another director's company from phase B, that director agreeing
  (§VII.3.8), through the family's purchase offers.
- Loans: 50% interest rounded down (§VII.3.9), unlike China's rounding up.

## Variants (§XI)

The game option **Board** chooses the base game or a variant (`variants.ts`, stored as the
title field `variant`). Each variant's terms are data: starting capital, certificate limit, the
privates, companies and investors in play, and the train counts (a `TrainDepot` supply
variant; restored 2-trains as many as 2-trains, the backs of their cards). Companies, privates
and investors a variant leaves out are closed from the start, hold no certificates, cash or
stations, and are left out of the auction and the lists; removed investors are also listed in
`removedInvestorIds`, as 1880's random investors are.

Boards: the variants' boards are parts of the full map at the same coordinates, as 18xx.games
builds them. The tile set's board variants (`boards.ts`) leave out the hexes a board does not
have, print its own red and gray tiles (Transylvania's Cernăuți, Istanbul, Rădăuți and Brașov;
the Regatul's Vienna & Budapest, F1's home, and Cluj-Napoca; Amira's red Sibiu tile, the TR's
home, which the manifest counts as L155), reprint terrain where the board differs, and print no
political border. A variant's home reservation moves F1 to Vienna on the Regatul; the investor
is placed at its reservation.

Amira (`amira.ts`): her companies' 30% director's certificates sit in her own pool, so each is in
receivership and run through the family's receivership rules:

- The first company is drawn as the game begins, never the TR, at Ł70 in its third slot. The
  second and third are drawn as the stock rounds the last 2+2-train and the last 3+3-train bring
  end (the draw runs as operating resumes, before the next company's turn), each in the next free
  slot after the train purchase marker's, round the chart; with none left, the draw is skipped.
- They receive no capital, keep Amira as director whoever holds more shares (community ruling
  R3), lease the train on sale for each run as investors do (to the end of the game), pay no
  terrain or station costs, lay one tile a turn with no building rights and none from phase D,
  and always pay out in full; the 30% in her pool earns nothing. Prices move as for any
  company.
- The priority deal holder (first in the turn order) builds the first and third companies'
  track and places the second's stations; the other player the rest; the player building track
  also runs the trains. The station chooser picks a home city where there is a choice (VRL).

Family additions for the variants: tile set board variants that leave hexes out, reprint
terrain and drop a border kind (see the board delegate's notes in the map section); receivership
`stepOperators` for players deciding a receiver's track, stations and runs; station rules'
`homeChooser`; foreign investors' `alsoLeases` and homes placed at their reservations;
permit companies' `automaton` companies and certificate limits by game; a leased train of an
unlimited supply leaving play when returned; the game table's `playerCardsExtra`, where
Amira's card stands after the players'.

## Owner questions

All decided by the owner on 2026-12-01.

1. Six-player starting capital: the rulebook prints Ł360 twice; the stock market board and
   18xx.games say Ł340. Ł340 is used (the board's value).
2. After the last 6E-train's final stock round, the last 8-train brings no further stock round;
   the rulebook names only restored 2-trains as exceptions. Kept, as 18xx.games does: its
   `TRAINS_NOT_TRIGGERING_SR` is `2R 8 8E` for Romania (`2R 8E 10` for 1880).
3. REMAR: 18xx.games closes P5 (and an unassigned tender) with the first 3+3-train. The rulebook
   says nothing of it; P5 is kept open, its tender assignable at any time.
4. Borders open with phase B, which the first 3-train bought or exported starts (§VII.3.11;
   Lonny's R2). 18xx.games opens them a phase earlier, at the first 2+2.
5. Electroputere's company may be one at its limit, then discarding trains of its director's
   choice; 1880's Rocket prefers a company with room.
6. If no company has started when a stock round ends, another stock round follows at once; the
   rules are silent, and otherwise no train is ever bought and no stock round returns.
7. A game's board and player count are chosen apart, and the site cannot tell a player count
   is wrong for a board before the game starts. A two-player game set to the whole map plays the
   Regatul României; a variant set for more players than it takes plays the whole map.
8. VRL's home: the board prints its logo on Ploiești, but VRL may take either city of H16 (as
   18xx.games); no other company may place a station there before it does (§VII.3.4).
9. Chișinău prints 20/50/30/40, green above brown, on the board and in 18xx.games; kept.
10. Tiles: #6 ×7, #57 ×6 and #887 ×6 as the overview prints (two buyers on BGG found #6 and #57
    the reverse; 18xx.games has #887 ×5).
11. Amira: her trains run the best run, like every run on the site. The press is made by
    whoever is already acting for her company when its run comes: the player placing its
    stations when its station step gave them one to place, otherwise the player building its
    track.
12. Amira: the rules do not say whether her companies need building rights; as they "may always
    lay or upgrade exactly one track tile", they need none.
13. Amira: "the next free space after the train purchase marker" is read in operating order,
    round the chart from the marker's slot to the first free one.
14. Amira: her second and third companies are drawn as operating resumes after the stock round,
    before the next company's turn, so they may wait for the interrupted company to finish.
15. P1 may be closed on its owner's own turns only: their stock turn, or a step of a company they
    direct (§II.3.1 "any time"), not as an out-of-turn action.
