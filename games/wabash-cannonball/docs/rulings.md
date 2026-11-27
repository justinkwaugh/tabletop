# Wabash Cannonball rulings

The decisions taken where the printed rules are silent or leave a gap, as implemented. This file records decisions only; it does not restate the rules. Each ruling names the tests that hold it.

## Setup

- **The game seats 2 to 6 players, each starting with $120 divided by the number of players:** $60, $40, $30, $24 or $20. The rules give the cash formula but no player range. Tests: `components/rules.spec.ts` "give each player $120 divided by the number of players (rulings: player counts and cash)", "have no setup for fewer than 2 or more than 6 players"; `definition/definition.spec.ts` "seats 2 to 6 players, 4 by default"; `definition/setup.spec.ts` "gives each player $60", "$30", "$20".
- **The first seat opens the PA auction.** The rules have a banker open it; there is no banker here, so the first player in the table's seat order opens it and bids first. Tests: `definition/setup.spec.ts` "opens the PA auction with the first seat (rulings: who opens the first auction)".

## Money

- **The bank never runs out.** The money in the box is finite, but no rule covers the bank running dry, so the game keeps no bank balance: payments from the bank are always made in full. Tests: `model/state.spec.ts` "has no bank balance that could run out (rulings: the bank is unlimited)".

## Share auctions

- **Bids are whole dollars, each above the last and at least the minimum, and never more than the bidder’s cash. A player who cannot afford the next legal bid is passed out at once.** The rules say only that bidding goes clockwise from the opener and that a pass is final. When everyone else is passed out, the high bidder buys the share; when nobody can bid at all, the share goes to its opener for nothing, as an unbid share does. Tests: `actions/shareAuction.spec.ts` "goes clockwise from the opener, and a pass is final", "refuses a bid under the minimum, or not above the last bid", "refuses a bid over the bidder’s cash", "refuses a bid in part dollars", "passes out a player who cannot afford the next bid", "sells to the last bidder when nobody else can afford more" (rulings: bidding).
- **The Wabash's opening share asks at least its opening income, $1 or $3.** The rules give no minimum for it, so it follows every other auction: the dividend with the offered share sold, rounded up. Tests: `model/economy.spec.ts` "is the Wabash’s opening income, $1 or $3, for its first share (rulings: the Wabash’s opening minimum bid)".
- **The player who takes Capitalization opens its bidding and may pass; if nobody bids, that player takes the share for nothing.** The rules give no outcome for an unbid Capitalization share; this follows their own rule for the opening and Wabash auctions. Tests: `actions/capitalize.spec.ts` "lets the chooser pass, and gives an unbid share to the chooser for nothing", "gives the share to the chooser when nobody can afford the minimum" (rulings: Capitalization opener and no bid).
- **A player who takes Capitalization may offer no share.** Tests: `actions/capitalize.spec.ts` "may take Capitalization and offer no share" (rulings: taking a Decision and doing nothing).

## Decisions

- **A Decision whose marker is not in End may be taken even when it can do nothing.** Its marker moves one box first; then no share need be offered, no hex developed and no railroad chosen to build. Tests: `actions/capitalize.spec.ts` "may take Capitalization and offer no share"; `actions/develop.spec.ts` "may be taken with no hex developed (rulings: taking a Decision and doing nothing)"; `actions/expand.spec.ts` "may be taken with no railroad (rulings: taking a Decision and doing nothing)".

## Track

- **A railroad has built all its track when its buildable cubes are gone.** Its start-city cube and its income marker come from the same supply but are never built, so the buildable cubes are PA 19, B&O 21, NYC 23, C&O 25 and Wabash 10. Tests: `components/rules.spec.ts` "build with every cube but the start-city cube and the income marker (rulings: buildable cubes)"; `model/expansion.spec.ts` "needs a buildable cube left (rulings: buildable cubes)"; `model/endCheck.spec.ts` "comes when three railroads have built all their track (rulings: buildable cubes)".
- **New track connects only through the railroad's own cubes.** Each track goes next to a hex holding that railroad's cube, its start city included; another railroad's cubes never connect it. Tests: `model/expansion.spec.ts` "only next to its own track, its start city included (rulings: connection)"; `actions/expand.spec.ts` "is refused a hex not next to the railroad’s own track (rulings: connection)".
- **Chicago is built like a shared city.** It prints a cost and two incomes as a city does (3, 7 and 7), so any number of railroads may enter it, each paying 3 times one more than the railroads already there and each gaining 7 income. It is never developed. Tests: `model/expansion.spec.ts` "multiplies Chicago’s printed 3 like a city’s (rulings: Chicago is a shared city)"; `model/network.spec.ts` "is 7 for Chicago, whoever is there already (rulings: Chicago is a shared city)"; `model/development.spec.ts` "is never a farm or Chicago (rulings: Chicago is a shared city)".
- **Fort Wayne is an ordinary city, not a start city.** Any railroad may build there. The Wabash's income counts Fort Wayne at its current value like any other hex, so it opens at 1, or at 3 when Fort Wayne is developed. Tests: `components/map.spec.ts` "makes Fort Wayne, the Wabash’s start, an ordinary city that prints 1|1|3"; `model/network.spec.ts` "opens the Wabash at 1, or at 3 when Fort Wayne is developed (The Wabash)".
- **One railroad builds all the track of an Expansion.** The player picks one railroad they hold a share in, and only it builds that Expansion. Tests: `actions/expand.spec.ts` "moves its marker one box and builds for a railroad the player holds a share in", "is refused for a railroad the player holds no share in" (rulings: one railroad per Expansion).
- **Each track is its own action.** The player ends the Expansion when they choose; it ends by itself at three track, or when the treasury, the cubes or the legal hexes run out. Tests: `actions/expand.spec.ts` "builds one track per action, paid from the treasury, its income added", "ends when the player chooses", "ends by itself at three track, recorded by CompleteExpansion (rulings: one track per action)", "ends by itself when the railroad can build nothing", "is refused a fourth track".
- **A railroad that builds into Chicago pays its Chicago Dividend when its Expansion ends, and the first one opens the Wabash then.** The rules say the dividend is paid at once but also list it among the events after the Decision; the Expansion's end is where both fit, so track built after Chicago in the same Expansion counts toward the dividend. Tests: `actions/expand.spec.ts` "records a Chicago entry for the Chicago Dividend"; `definition/turnFlow.spec.ts` "resolves an Expansion into Chicago through the events", "orders the events Chicago Dividend, the Wabash opening, then General Dividends" (rulings: when the Chicago Dividend and the Wabash opening happen).

## Income

- **A mine adds 1 income when a railroad enters it, and 2 more when it is developed.** A mine is developed only once a railroad is in it, so no railroad ever enters a developed mine. Tests: `model/network.spec.ts` "is 1 for a mine (rulings: mine income)"; `model/development.spec.ts` "gives the railroad in a mine 2 more income (rulings: mine income)"; `actions/develop.spec.ts` "gives the railroad in a developed mine 2 more income (rulings: mine income)".
- **A railroad entering a developed city gains its developed income.** Tests: `model/network.spec.ts` "is a city’s undeveloped income, or its developed income once it is developed (rulings: entering a developed city)".

## Development

- **An industrial city may be developed by a Decision only when a railroad is in it.** Detroit's step after General Dividends needs no railroad there. Tests: `model/development.spec.ts` "is an industrial city only with a railroad in it (rulings: developing an industrial city)", "gives every railroad in Detroit 1 more income".
- **Developing a timber pays $2 from the bank into the treasury of the railroad there.** A timber holds one railroad, so there is never more than one to pay. Tests: `model/development.spec.ts` "pays $2 into the treasury of the railroad in a timber, and no income (rulings: timber pays the railroad there)"; `actions/develop.spec.ts` "pays $2 into the treasury of the railroad in a developed timber (rulings: timber pays the railroad there)".

## Ending the game

- **The Wabash counts toward three railroads sold out.** Its two shares count like any railroad's. Tests: `model/endCheck.spec.ts` "comes when three railroads have sold all their shares, the Wabash counting (rulings: the Wabash counts as sold out)".
