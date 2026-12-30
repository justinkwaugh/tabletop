# Horseless Carriage scenarios

The dev harness lists the JSON files in this folder under **Scenarios** (see [harness scenarios](../../../../docs/harness-scenarios.md)). They are positions from bot games, written by `scripts/build-scenarios.mjs`. After a change to the State or an Action, build the logic package and regenerate them all:

```bash
(cd games/horseless-carriage && pnpm build) && cd games/horseless-carriage-ui && node scripts/build-scenarios.mjs
```

`src/lib/model/scenarioFiles.spec.ts` checks that each holds what is said of it here.

## Building

- **First departments**: the setup, with a research and a planning department to place.
- **First year**: an empty floor but for the two departments, and the first mainline to place.
- **Building year 3**, **Building year 5**: a factory to extend, with stations that can have another arrow.
- **Building waiting**: the last player in order has handed in a plan that waits for the three ahead. In Protected mode, choose Wilhelmina_vdBerg to see the plan and take it back.
- **Plan returned**: a player ahead took the last car mainline, so the plan came back with it marked. A prepared position, not a played one.
- **Building five players**, **Building introductory**: the same decision with five players, and in the introductory game.

## Research and focus

- **Research first**: the first marker to move, with one research department.
- **Research year 4**, **Research five players**: several markers to move, on crowded tracks.
- **Focus year 3**, **Focus five players**: the order of play to settle, beginning with whoever has the most Gantt charts.

## Selling

- **Selling first**: the first sale of the game, with a window to place.
- **Selling with windows**: windows of others already on the market.
- **Selling year 4**, **Selling five players**: one of several dealerships to choose, another under the minimum.
- **Selling introductory**: normal cars only.
- **Selling many cars**: three cars and three trucks to sell through a window of 2×2, which reaches other buyers in each of its places. A prepared position, not a played one.

## Demand and the end

- **Playing cards**: the first hand, with cards that are not for this year yet.
- **Playing cards late**: a market full of sparks, with the quadrant to choose.
- **Last year**: the seventh year, after which the game ends.
- **End of game**: the final market with a tie for second place.
