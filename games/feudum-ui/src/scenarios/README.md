# Feudum scenarios

The dev harness lists these under **Scenarios**, one for each card, power and special decision. Each opens on the seat whose decision it is, with no actions behind it but for End finished, and opening one again starts it over. All seats are played from the one screen.

The files are written from the fixtures of `src/lib/testing/fixtures.ts`, by the list in `src/lib/testing/scenarios.ts`. After a change to either, build `@tabletop/feudum` and run, in `games/feudum-ui`:

```
SCENARIOS=write pnpm exec vitest run scripts/scenarios.build.spec.ts
```

The same fixtures write the same bytes. Take a file away by hand when its line leaves the list; `src/lib/testing/scenarioFiles.spec.ts` checks that the list, the folder and this page agree, and that each file is what the fixtures write now. This folder takes only positions the script writes; a saved game goes elsewhere.

The seats are Ana, Bram, Cleo, Dov and Esme. Every table has the same map: in the forest a farm, an outpost and a town from left to right, until a feudum is built on one. 3★ means three status stars in a guild.

## Setting up

- **Setup goods.** Ana chooses three starting goods. Choose saltpeter, sulfur and iron, the sulfur for the barrel: Bram is asked next. Two of one kind can't be chosen.
- **Setup pawn.** Goods are chosen and Ana places a pawn. Choose the knight and a starting space: Ana becomes master of the Knight Guild and Bram is asked. The other spaces are not offered.

## Choosing the hand

- **Hand and pouch.** All three seats choose at once, and Ana holds a saltpeter and a sulfur. With the saltpeter in the pouch Ana chooses five cards; with the sulfur, or nothing, four.
- **Hand two cards in one turn.** Ana has a sulfur in the pouch, and Migrate and Move in hand. Play Migrate as the first of two cards, then Move: only then is Bram asked. On Ana's later turns the two-card turn is no longer offered.

## The cards

- **Card migrate.** Ana's alchemist stands on the forest's outpost. Bring a second pawn on for 1 food: beside the alchemist, or, by Distant Kin, on any starting space. Or take the alchemist off, for free: Ana leaves the Alchemist Guild.
- **Card move and pilfer.** Ana has a monk and two farmers on the map, so three steps, and rules the forest's farm. Walk the monk from the desert to the forest's outpost, move a farmer one step, then take the monk's extra step (Godspeed) to the forest's town and pilfer a target from Bram's archery butt there: it becomes an influence marker. A fourth ordinary step is refused, and nothing can be pilfered from the farm Ana rules.
- **Card move by vessel.** Ana's farmer stands on a desert port with an abandoned ship, and Ana holds another. Sail by boarding the ship left there, which keeps the other in supply, or by placing the one held. It may also be placed before the card is played.
- **Card move by ferry.** The Alchemist Guild has no vessel for sale, so the ferries run. Cross the desert's river by ferry for 2 shillings, or walk by road for nothing.
- **Card move a monster.** Ana has a farmer on the map and the sea serpent at sea, so two steps. Swim the serpent through the desert port to the badlands. It can't leave the water by road.
- **Card move when pinned.** Another seat's behemoth stands on the forest's town with one of Ana's three farmers. That farmer can't move; the other two share three steps.
- **Card influence.** Bram's merchant stands on the forest's outpost, which Ana rules, and Bram's farmer on an empty desert farm. Place on both spaces, or on either alone. At the outpost Bram becomes the serf; for 1 shilling (Money is Influence) Bram becomes its ruler and Ana the serf.
- **Card improve.** Ana rules the forest's town and holds a king's seal. Improve the town, choosing the feudum's guild: Ana scores 4 vp, takes the forest's top region tile, and joins that guild as its master.
- **Card improve tile too new.** The same town in epoch III, with an epoch IV tile on top of the forest's stack. Ana must choose another stack to take an earlier tile from: the desert, the badlands or the mountains. It scores nothing.
- **Card improve tend landscape.** Bram is Ana's serf on the forest's outpost, with a wood, an orchard tile and an archery butt tile. Tend one there for 2 vp: it fills with three. Collect and one goes to Ana, two to Bram; or leave all three lying.
- **Card explore.** Ana rules an outpost and a feudum. Explore draws three writs, one to keep. Pay the iron (Shovels & Swords) to draw two more and keep another; without it the turn ends.
- **Card harvest.** Ana rules three farms, with a farmer on the map and a bead of 2, for a harvest of 9 goods. The goods are seen before deciding (Inspect the Harvest): take 3 favours and the bead turns over, or none and Ana keeps it. Either way it scores 1 vp.
- **Card harvest sulfur.** Ana rules three farms and has a bead of 2, but no farmer, so favours are taken unseen, and only sulfur is left in the haversack. Take them: three sulfur come, and the box under Ana's pieces asks how many go in the wine barrel. The turn passes once one is pressed, and Undo asks again. Put all nine on the farm instead and nothing is asked.
- **Card tax.** Ana rules three towns and has a knight on the map. Tax brings 4 shillings, and an influence marker from the general supply if Ana takes it (Reinforcements).
- **Card conquer add to the attack.** Bram, with three pawns, has attacked Ana's knight on the forest's outpost, 3 against 2, and Ana did not defend. Add saltpeter, and the bow and the sword for free, or the crossbow for a wood and the longsword for an iron. The most Bram can reach is 9. Bram wins whatever is added, scores 2 vp and is offered a military service disc.
- **Card conquer a feudum.** Ana's feudum stands on the forest with Bram as its serf. Attack the feudum with Conquer and decline Ana's Defend: with nothing added it is 4 against 4 and fails; with one saltpeter Bram wins, scores 4 vp, and rules the outpost that is left.
- **Card conquer a monster.** Ana's behemoth stands beside Ana's knight on the forest's outpost, 3 to defend, and Bram's knight is there with three saltpeter. Attack the behemoth and add all three: Bram wins 4 against 3, scores 2 vp and is offered a military service disc. The behemoth goes back to the Knight Guild and Ana's knight stays. With two saltpeter or fewer the attack fails.
- **Card conquer answered.** Bram attacks Ana's knight, 3 against 2, and Ana holds Defend. Flip it: Ana scores 1 vp and the attack fails unless Bram adds something, as one saltpeter. Decline, and Bram wins without adding anything.
- **Card conquer starve.** Ana's noble stands where Bram is the serf. Play Conquer as Starve the People and decline Bram's answer: Bram's marker goes home, the bead leaves the Farmer Guild's chickens, and Ana is offered a military service disc. No vp.
- **Card conquer starve answered.** The same, with Bram asked, holding Defend and food. Answer with Royal Immunity: Bram pays a food, and the marker stays with a king's seal under it. Decline and it goes home.
- **Card conquer starve past a seal.** Ana has nobles on two spaces, Bram a serf on each, one with a king's seal under it. Only the other can be starved. Afterwards, on Bram's turn, Bram may take the seal back.
- **Card conquer last card.** Conquer is Ana's only card left, with Bram's pawn on Ana's space. It can't be played as a last card, nor as Starve the People: Ana can only forfeit it.
- **Card defend.** Nobody has attacked. Play Defend on Ana's turn for 1 vp.
- **Card repeat.** Ana's last card is Repeat; Conquer, Defend, Move and Explore are played, and Ana holds a saltpeter. Repeat Move: it is the second move of the round, so Ana may start on the epic voyage. Or pay the saltpeter (Déjà Vu) to repeat Explore. Conquer and Defend can't be repeated.
- **Card repeat voyage.** Ana is on the voyage's first space and has played Move this round. Repeat Move: the disc goes on to the second space unasked, and Ana draws two writs to keep one.
- **Card guild feast.** Bram has a sulfur in the barrel, and a knight on a desert farm with Ana's merchant, and Ana is master of the Merchant Guild. Feast on Ana there: Bram makes the master's push of four goods and scores its points and 3 vp more, 8 for two food and two sulfur. No reeve is offered. Or play Guild as usual.

## The guilds

A push is the guild master's, a pull the journeyman's, and a trade anybody's; a trade's price is shared with the guild's members, if it has any. After a push or a pull the seat may place a reeve, for 1 vp more. A pull that completes something scores 3 vp and draws two writs to keep one.

- **Guild farmer trade.** Ana rules two farms with goods and is not in the guild. Trade the four goods of one for two rewards, each a food or a shilling.
- **Guild farmer push.** Ana, the Farmer master, pushes two iron and a wood from the barn to the market, for 5 vp. The purse holds two shillings: one goes to Ana, and one stays for want of a journeyman.
- **Guild farmer pull.** Bram, journeyman, pulls a bead from the rosary: the game picks the highest or the lowest at random, and it lands on an empty chicken. Either scores 3 vp.
- **Guild merchant trade.** Cleo buys up to three goods, the cheapest of each kind first. For three at 1 shilling each, Ana the master and Bram the journeyman get a shilling each and the church's coffer the third.
- **Guild merchant push.** Ana, the Merchant master, pushes four goods to the carts, for 5 vp with two food and two sulfur.
- **Guild merchant pull.** Bram, journeyman, pulls two iron and a wood from the barn into the market.
- **Guild alchemist trade.** Ana buys a submersible or a flying machine for 3 shillings, one of which goes to Bram, the Alchemist master. No ship is for sale.
- **Guild alchemist push.** Ana, the Alchemist master, invents from the carts. A krud barrel fills every Knight row and scores 4 vp, a barrel and a vessel 5.
- **Guild alchemist pull.** Bram, journeyman, pulls two food from the market, which fills the food cart.
- **Guild knight trade.** Ana's row in the Knight Guild holds four markers. For 3 shillings take all four, or keep one and tame a monster, placing the behemoth or the sea serpent at once on a space it can reach.
- **Guild knight push.** Ana, the Knight master, sends markers of different colours to the supply and puts a seal on the scrolls for each. Only two scroll spaces are empty, so two markers at most; both complete two rows, for 5 vp.
- **Guild knight pull.** Bram, journeyman, invents one thing from full carts: a krud barrel, which fills every Knight row, or a vessel for sale.
- **Guild noble trade.** Three seals lie on the scrolls. Ana buys one or two at 3 shillings each; nobody is in the guild to share them.
- **Guild noble push.** Ana, the Noble master, pushes two of three seals from the scrolls to the rosary, for 6 vp whichever they are.
- **Guild noble pull.** Bram, journeyman, sends two markers of different colours from the Knight rows to the supply and puts two seals on the scrolls.
- **Guild monk trade.** For 3 shillings Ana draws a bead to keep. Bram, the master, and Cleo, the journeyman, get a shilling each.
- **Guild monk push.** Ana, the Monk master, pushes a bead to an empty chicken: the game picks the rosary's highest or lowest at random. The lowest brings the chickens to 6, for 5 vp; the highest to 9, for 6 vp. The coffer's two shillings are split with Bram, the journeyman.
- **Guild monk pull.** Bram, journeyman, turns a seal from the scrolls over onto the rosary.

## Royal writs

- **Writ food for shillings.** Before playing a card Ana holds the writ that pays 3 shillings for a food, or 7 for a food and a wood; a region tile can bring the wood. After it Ana still plays a card. The sword can't be played outside a fight. Any writ Ana holds can go under the deck, and Bram may put one there during Ana's turn.
- **Writs goods for vessels and shillings.** Ana holds three writs and enough goods to play all three. One gives a flying machine for a food or a ship for a wood; one a ship for a wood or a submersible for an iron; one 9 shillings for iron, wood and food, or 13 with a sulfur as well.
- **Writ three stars west.** Ana has 3★ as Farmer, Merchant and Alchemist, and the writ that rewards one of them: three goods, 3 shillings, or any vessel.
- **Writ three stars east.** The same for the Knight, the Noble and the Monk: three influence markers, a king's seal, or a bead.
- **Writs over the limit.** Ana holds four writs, one too many. Play or forfeit a card: one must go under the deck before Bram's turn. If Ana plays a writ first, nothing is asked.

## Region tiles

- **Tile pays a shortage.** Ana has no goods and two region tiles. Migrate a pawn onto the board: a tile pays the food. Or spend a tile first for any good, a sulfur straight into the barrel if wanted.

## The end of a round

- **Round end feeding.** Ana has three pawns, one food, one sulfur in the barrel and two region tiles. Feed one pawn with food and one with wine, and the third leaves the map; or spend a tile on a food for it. The round then ends, and the pawn on wine is drunk for the next.
- **Dawn scores.** Esme has the last card of the round. Forfeit it: every pawn is fed, the die is rolled until a tile goes, and epoch II dawns with its scores for guilds, landscapes and regions. Bram rules a feudum and has done no military service, so loses 3 vp. Ana, Cleo and Esme then collect from their landscapes, in any order; Cleo's silver mine gives Cleo 5 shillings and Ana 1.
- **Dawn landscapes.** A table of three seats. Epoch II has dawned and is scored, and Ana has an archery butt and a sulfur mine to collect from, six on each. Both lie under Bram's rule: Ana gets five of each and Bram one. The targets become influence markers, and up to three sulfur can go in the barrel. Either may also be left.

## The end of the game

- **End in stages with a tie.** Esme has the last card of the game. Forfeit it and feed: the last dawn and the final scoring play out in stages, over the voyage, the empires, the shillings and the charters. Ana, Bram and Cleo tie on 80 vp; Ana and Cleo have two sulfur in their barrels to Bram's one, and share the win.
- **End finished.** A finished game of five seats, won by Ana: Ana and Bram tie on 80 vp, and Ana has more sulfur in the barrel. The final scores are on the table and nobody is asked anything. This file keeps the actions of the last turn, so the history steps back through the last dawn and the scoring.

## The table

- **Seats two.** Two seats at the start of a round, Ana to play. Each forfeited card passes the turn to the other.
- **Seats five long names.** Epoch III with five seats, two of their names as long as a name may be, each with cards played and points scored. The second holds something of everything: tiles, writs, seals, beads and every kind of vessel.
