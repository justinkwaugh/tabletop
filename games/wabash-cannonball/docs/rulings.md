# Wabash Cannonball rulings

The decisions taken where the printed rules are silent or leave a gap, as implemented. This file records decisions only; it does not restate the rules. Each ruling names the tests that hold it.

## Setup

- **The game seats 2 to 6 players, each starting with $120 divided by the number of players:** $60, $40, $30, $24 or $20. The rules give the cash formula but no player range. Tests: `components/rules.spec.ts` "give each player $120 divided by the number of players (rulings: player counts and cash)", "have no setup for fewer than 2 or more than 6 players"; `definition/definition.spec.ts` "seats 2 to 6 players, 4 by default"; `definition/setup.spec.ts` "gives each player $60", "$30", "$20".
- **The first seat opens the PA auction.** The rules have a banker open it; there is no banker here, so the first player in the table's seat order opens it and bids first. Tests: `definition/setup.spec.ts` "opens the PA auction with the first seat (rulings: who opens the first auction)".

## Money

- **The bank never runs out.** The money in the box is finite, but no rule covers the bank running dry, so the game keeps no bank balance: payments from the bank are always made in full. Tests: `model/state.spec.ts` "has no bank balance that could run out (rulings: the bank is unlimited)".

## Track

- **A railroad has built all its track when its buildable cubes are gone.** Its start-city cube and its income marker come from the same supply but are never built, so the buildable cubes are PA 19, B&O 21, NYC 23, C&O 25 and Wabash 10. Tests: `components/rules.spec.ts` "build with every cube but the start-city cube and the income marker (rulings: buildable cubes)".
