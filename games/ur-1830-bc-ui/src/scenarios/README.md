# Harness scenarios

Each file is a bot game played with real actions up to a position, written by
`scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs [slug]`). The actions come with it, so Undo and the history work.

## Dividing the nations

The opening division of a four-player game: Gudea has offered 115 SPL on Der, and Ninsun is to
act with Ashur as the treaty nation.

- As Ninsun, press Take for Ashur at its price, or Offer on a later nation and choose the amount.
- Turn on Non-active view: the same table shows in the waiting panel with Gudea's offer on Der,
  the line reads "Ninsun may take Ashur or offer on a later nation", and nothing can be pressed.

## Nation auction

Gudea and Ninsun both held offers on Der when its turn came, so it goes to auction; Ninsun bid
120 and Gudea is to bid or withdraw.

- As Gudea, raise the bid with the stepper and press Bid, or Withdraw.
- Turn on Non-active view: the waiting panel shows the high bid and the two bidders, the line
  reads "Gudea bids for Der", and there is no Bid or Withdraw.

## Settlement second round

Round 2, the settlement phase, Ishbi to act with 157 SPL.

- Press a gold-marked area: the panel offers to settle it at its price; press Settle and the
  area takes Ishbi's seal and the price leaves Ishbi's purse.
- Press one of Ishbi's own areas: it turns into a sale; press more of the same land type to sell
  them together.
- Bid for primogeniture with the stepper, or dissolve Barahshum and choose where it digs.

## State turn mid game

Round 8, Babylon's turn in the development phase, ruled by Ninsun, with two 1+1 crews.

- Press "Dig 1+1", then a marked area and a marked neighbour: the panel names the canals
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

## Assimilation

Round 11, era III, Elam's turn in the development phase, ruled by Ninsun, with 355 SPL in its
treasury. Calah is independent and belongs to Enheduanna.

- Under Assimilate, set Calah's price between 35 and 140 and propose it: Enheduanna must answer.
- Accept as Enheduanna: Calah joins Elam and the price leaves Elam's treasury. Refuse: Calah
  stays Enheduanna's and Elam's turn goes on.

## Calah

Round 13, era III, Akkad's turn in the development phase, ruled by Enheduanna. Akkad assimilated
Calah (the generator steers that; the bots never do it themselves).

- Press Dissolve Calah, choose Reservoir or Pump: the areas in Calah's hills or next to them where
  it may stand are marked; press one and the waterwork is built free, and Calah is dissolved.

## Invasion within reach

Round 24, Elam's turn in the development phase, ruled by Gudea, with 203 SPL. "5 ↓" under the
river's mouth: five water will reach the sea in the coming rainy season.

- Press Reservoir: one place to build has a red outline, and the panel says building there would
  make a Southern invasion possible.
- Build there: the red warning appears as the action panel's top band, and the sea figure turns
  red with its range (0 to some water, depending on the land the monarchs irrigate).

## Risky sites

Round 29, Akkad's turn in the development phase, ruled by Gudea, with 252 SPL. The rain is safe
("1–2" at the mouth).

- Press Reservoir: eleven areas stay lit. Seven have a red outline, because building there would
  make a Southern invasion possible (five) or certain (two); the panel says so. The other four are
  safe. All eleven are equally bright, since any of them can be pressed.

## Raising money for a crew

Round 21, Sumer's turn in the development phase, ruled by Gudea. Sumer has no digging crew and
110 SPL; Gudea has 231 SPL, short of the 400 a crew costs.

- The panel shows Crew cost 400, Treasury pays 110, You pay 290 and, in red, To raise 59.
  Gudea's land is marked, and there is no Revolution button while selling can still raise the
  money.
- Press a marked area: the figures add This sale and You keep (or Still to raise), and land that
  would raise more than needed is no longer marked. Sell, and the panel offers only Hire a crew.

## Game end

Round 39, the barbarians invade: the panel ranks the players by wealth, cash plus land.
