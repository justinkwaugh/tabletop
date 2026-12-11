# Harness scenarios

Each file is a bot game played with real actions up to a position, written by
`scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs [slug]`). The actions come with it, so Undo and the history work.

## Settlement second round

Round 2, the settlement phase, Ishbi to act with 157 SPL.

- Press a gold-marked area: the panel offers to settle it at its price; press Settle and the
  area takes Ishbi's seal and the price leaves Ishbi's purse.
- Press one of Ishbi's own areas: it turns into a sale; press more of the same land type to sell
  them together.
- Bid for primogeniture with the stepper, or dissolve Barahshum and choose where it digs.

## State turn mid game

Round 8, Babylon's turn in the development phase, ruled by Ninsun, with two 1+1 crews.

- Press "Dig · crew 1+1", then a marked area and a marked neighbour: the panel names the canals
  and junctions; Dig draws the canal and the crew is spent.
- Press Reservoir or Pump: the areas it may stand on are marked; press one to build it.
- End Babylon's turn passes development to the next state.

## Water to distribute

Round 30, the rainy season, Gudea directing 10 water at G5.

- The areas the water can reach are marked; press them to irrigate and press a pump once for
  each unit it should lift on. The panel counts what is placed and names what is wrong;
  "Send the water" is enabled once the allocation is legal.

## Harvest to use

Round 8, the rainy season, Gudea deciding Sumer's 40 SPL harvest.

- Share it: the landowners are paid and the next harvest comes up.
- Store it: with more than one waterwork to give up, the removable ones are marked; press one.

## Game end

Round 39, the barbarians invade: the panel ranks the players by wealth, cash plus land.
