# 1848 table interaction and visual contract

1848 renders the shared 18xx table through `Session1848`, a specialization of the shared 18xx
session. Shared modules own the private sale (`DescendingSaleModule`), stock trading, tile and
station staging, routes, payouts, train purchases, loans, the cash crisis, history and the single
contextual Undo; their behaviour is recorded in the
[18xx-ui contract](../../../libs/18xx-ui/ui-interaction-visual-contract.md). This contract covers what
1848 adds.

## Visual intents

- **Colonies.** Untiled land hexes print in their colony's ground (`locationTints`); a laid tile
  covers it. Colony borders are drawn as heavy province borders: every one is a gauge change.
- **K cities.** Brisbane, Sydney, Adelaide and Melbourne print a K beside their city until their
  green tile (`printedUpgradeLabels`); Perth's red hex prints its own K.
- **Private sale.** The action area lists every private of the sale with its power and income;
  one on sale shows its price and floor, one sold keeps its place, dimmed, with the price paid and
  its buyer. The player on turn has Buy (at the price) and −£5 (lower to the floor) on each row on
  sale, each one Action; Pass appears only when the rules allow it. Beside the list: the player's
  cash and the players who passed since the last purchase or cut.
- **Bank of England.** The board panel shows its loan track (covered spaces dark, the price now
  outlined, the 16th loan's space marked End), its cash, share price, revenue, the companies
  it has lent to and its stations, each naming a hex that the map reveals when pressed.
- **Tasmania tile.** When the tile must be placed, the map highlights I4 and I5 and the action area
  only says to place it; a hex is one Action (PlaceTasmania, its first legal rotation). When it
  may be placed beside a build, the action area offers "Place the Tasmania tile", a manual local
  selection: it hands the map to the two hexes until a hex is chosen or Undo pops it, leaving the
  map to track laying otherwise.
- **Compulsory purchase.** When the company must borrow for a train, the action area explains the
  terms (loan value, 2 then 3 spaces, receivership first means no train) above the shared train
  panel, whose bank trains each show the loans they take and the price they leave, or in red that
  the loans take the price to £0 and no train is bought. A train is one press, one `BuyTrain`.
- **Receivership's compensation.** The shared cash crisis lists the director's sales; once none is
  left, "Borrow the rest from the bank" (the title's `insolvency.settlement`) ends it as one Action.
