# Card territory

The family library for territory games played with Looney Pyramids on a board of cards: Zarcana,
the first title on it, then Zark City and Gnostica. It holds what the three share; each title keeps
its own cards' powers, its turn and its Actions.

- `pyramids.ts`: sizes and facings, and `PyramidStock`, a title's pyramids per size and colour,
  from which a pyramid's id gives its colour and size.
- `grid.ts`: spaces on the table's grid, side and corner neighbours, and whether cards stay joined
  (`isConnected`, through corners for Zark City's Fly).
- `board.ts`: `HydratedPyramidBoard`, the cards and pyramids on the table, which titles extend with
  their own territory and pyramid shapes: territory, wasteland and void, occupy and control,
  stashes, and pyramids lost to the void. `targetSpaceOf` for titles whose pyramids point.
- `tarot.ts`: the 78-card tarot, its majors, suits and ranks, and their names.
- `piles.ts`: a deck that shuffles the discards in when it runs out, and taking cards from a
  pile or hand.
- `factions.ts`: the fields every colour at the table has, its hand seen only by its player. Which
  colour it is comes from its id, in the title's code, and is not stored.
- `bids.ts`: the strongest of sealed bids, for each title's own tie rule.

The drawing that goes with it is in `libs/card-territory-ui`.
