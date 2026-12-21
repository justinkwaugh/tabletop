# Harness scenarios

Each file is a bot game played with real actions up to a position, written by
`scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs [slug]`). The actions come with it, so Undo and the history work.

The games are played by the strategist bot (`strategistAction` in the logic package's testing
exports), which settles land the water can reach, digs from the rivers to settled land, builds
waterworks where they irrigate the most and ends the game when it is well ahead, so the boards look
like real play. Risky sites alone comes from the random bot, which reaches positions the
strategist avoids. When a position is not reached, `BOT_SEED=<n>` tries another game.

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

Round 2, the settlement phase, Ninsun to act with 136 SPL.

- Press a gold-marked area: the panel offers to settle it at its price; press Settle and the
  area takes Ninsun's seal and the price leaves Ninsun's purse.
- Press one of Ninsun's own areas: it turns into a sale; press more of the same land type to sell
  them together.
- Bid for primogeniture with the stepper, or dissolve Barahshum and choose where it digs.

## State turn mid game

Round 8, era III, Babylon's turn in the development phase, ruled by Ninsun, with a 2 crew and
257 SPL.

- Press "Dig 2", then a marked area and marked neighbours: the panel names the canals and
  junctions; Dig draws the canal and the crew is spent.
- Press Reservoir or Pump: the areas it may stand on are marked; press one to build it.
- End Babylon's turn passes development to the next state.

## Water to distribute

Round 13, the rainy season, Ninsun directing 6 water at G2: its own area, three more and the
pump at F2.

- The areas the water can reach are marked; press them to irrigate and press a pump once for
  each unit it should lift on. The panel counts what is placed and names what is wrong;
  "Send the water" is enabled once the allocation is legal.

## Harvest to use

Round 8, the rainy season, Ishbi deciding Elam's 175 SPL harvest.

- Share it: the landowners are paid and the next harvest comes up.
- Store it: with three waterworks to give up, the removable ones are marked; press one.

## Assimilation

Round 8, era III, Persia's turn in the development phase, ruled by Ishbi, with 564 SPL in its
treasury. Persia has just become active and has still to hire its crew. Calah is independent and
belongs to Enheduanna.

- Under Assimilate, set Calah's price between 35 and 140 and propose it: Enheduanna must answer.
- Accept as Enheduanna: Calah joins Persia and the price leaves Persia's treasury. Refuse: Calah
  stays Enheduanna's and Persia's turn goes on.

## Calah

Round 8, era III, Persia's turn in the development phase, ruled by Ishbi. Persia assimilated
Calah (the generator steers that; the bots never do it themselves).

- Press Dissolve Calah, choose Reservoir or Pump: the areas in Calah's hills or next to them where
  it may stand are marked; press one and the waterwork is built free, and Calah is dissolved.

## Invasion within reach

Round 9, era IV, Akkad's turn in the development phase, ruled by Ninsun, with 420 SPL. "1 ↓"
under the river's mouth: one water will reach the sea in the coming rainy season.

- Press Reservoir: three places to build have a red outline, and the panel says building there
  would end the game with a Southern invasion.
- Build there: the red warning appears as the action panel's top band, and the sea figure turns
  red at 0.

## Risky sites

Round 29, Akkad's turn in the development phase, ruled by Gudea, with 252 SPL. The rain is safe
("1–2" at the mouth).

- Press Reservoir: eleven areas stay lit. Seven have a red outline, because building there would
  make a Southern invasion possible (five) or certain (two); the panel says so. The other four are
  safe. All eleven are equally bright, since any of them can be pressed.

## Raising money for a crew

Round 10, the Millennium era, Sumer's turn in the development phase, ruled by Gudea. Sumer has no
digging crew and 305 SPL; Gudea has 80 SPL, short of the 400 a crew costs.

- The panel shows Crew cost 400, Treasury pays 305, You pay 95 and, in red, To raise 15.
  Gudea's land is marked, and there is no Revolution button while selling can still raise the
  money.
- Press a marked area: the figures add This sale and You keep (or Still to raise), and land that
  would raise more than needed is no longer marked. Sell, and the panel offers only Hire a crew.

## Game end

Round 11, the Southern Peoples invade: the panel ranks the players by wealth, cash plus land.
