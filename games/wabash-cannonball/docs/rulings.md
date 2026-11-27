# Wabash Cannonball rulings

The decisions taken where the printed rules are silent or leave a gap, as implemented. This file records decisions only; it does not restate the rules. Each ruling names the tests that hold it.

## Setup

- **The game seats 2 to 6 players, each starting with $120 divided by the number of players:** $60, $40, $30, $24 or $20. The rules give the cash formula but no player range. Tests: `components/rules.spec.ts` "give each player $120 divided by the number of players (rulings: player counts and cash)", "have no setup for fewer than 2 or more than 6 players"; `definition/definition.spec.ts` "seats 2 to 6 players, 4 by default"; `definition/setup.spec.ts` "gives each player $60", "$30", "$20".
- **The first seat opens the PA auction.** The rules have a banker open it; there is no banker here, so the first player in the table's seat order opens it and bids first. Tests: `definition/setup.spec.ts` "opens the PA auction with the first seat (rulings: who opens the first auction)".

## Money

- **The bank never runs out.** The money in the box is finite, but no rule covers the bank running dry, so the game keeps no bank balance: payments from the bank are always made in full. Tests: `model/state.spec.ts` "has no bank balance that could run out (rulings: the bank is unlimited)".

## Track

- **A railroad has built all its track when its buildable cubes are gone.** Its start-city cube and its income marker come from the same supply but are never built, so the buildable cubes are PA 19, B&O 21, NYC 23, C&O 25 and Wabash 10. Tests: `components/rules.spec.ts` "build with every cube but the start-city cube and the income marker (rulings: buildable cubes)".
- **New track connects only through the railroad's own cubes.** Each track goes next to a hex holding that railroad's cube, its start city included; another railroad's cubes never connect it. Tests: `model/expansion.spec.ts` "only next to its own track, its start city included (rulings: connection)".
- **Chicago is built like a shared city.** It prints a cost and two incomes as a city does (3, 7 and 7), so any number of railroads may enter it, each paying 3 times one more than the railroads already there and each gaining 7 income. Tests: `model/expansion.spec.ts` "multiplies Chicago’s printed 3 like a city’s (rulings: Chicago is a shared city)"; `model/network.spec.ts` "is 7 for Chicago, whoever is there already (rulings: Chicago is a shared city)".
- **Fort Wayne is an ordinary city, not a start city.** Any railroad may build there. The Wabash's income counts Fort Wayne at its current value like any other hex, so it opens at 1, or at 3 when Fort Wayne is developed. Tests: `components/map.spec.ts` "makes Fort Wayne, the Wabash’s start, an ordinary city that prints 1|1|3"; `model/network.spec.ts` "opens the Wabash at 1, or at 3 when Fort Wayne is developed (The Wabash)".

## Income

- **A mine adds 1 income when a railroad enters it, and 2 more when it is developed.** A mine is developed only once a railroad is in it, so no railroad ever enters a developed mine. Tests: `model/network.spec.ts` "is 1 for a mine (rulings: mine income)".
- **A railroad entering a developed city gains its developed income.** Tests: `model/network.spec.ts` "is a city’s undeveloped income, or its developed income once it is developed (rulings: entering a developed city)".
