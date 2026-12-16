# Harness scenarios

Every file is written by `scripts/build-scenarios.mjs` (build the logic package first, then
`node scripts/build-scenarios.mjs [slug]`). Each is a bot game played with real actions up to a
position, and the actions come with it, so Undo and the history work. Regenerate them all
whenever the logic's state or actions change shape; `scenarioFiles.spec.ts` fails when a file no
longer holds a valid state.

## First restaurants

A four-player game before anything is placed. The player to act presses a marked square for the
door of the first restaurant, presses it again to turn the restaurant about its door, and
confirms with Open here. Pass is offered in the first round only.

## Bank reserve

Everyone chooses a reserve card at once. Use it for the three cards, the waiting view once a
card is chosen, and the card shown on the player's own guest check and nobody else's.

## First day

Turn 1, the first working day: one hire for the CEO, nothing else at work. The step rail shows
only Hire with work in it, and the hire ends the turn by itself, as nothing is left to do.

## Restructuring

Turn 5 of four players. Last turn's staff start at work. Press cards to send them to work or
back to the beach; the meters count the slots and the managers, and Lock in staff stays off
until the structure fits. Auto fill fills it. Also used for the hidden structures of the other chains.

## Freezer

Clean-up of the first turn, where one chain was given the freezer and fourteen items. Press
items to cross them out and crossed-out items to keep them after all; Close the freezer stays
off until ten or fewer are kept. Set up by hand, so it comes with no history.

## Freezer with room

The same clean-up with five items in the freezer. Everything fits, so Close the freezer is on
from the start, and any item can still be crossed out and thrown away.

## Order of business

Turn 5, structures open. The player to choose presses a free place on the track; the open slots
that set the order of choosing stand beside each chain.

## Mid game

Turn 6 with marketeers at work. Advertise: press the marketeer, a tile, a good, a marked square
and Start campaign; an airplane is placed from the edge of the map instead. The houses the
campaign would reach are ringed while its tile is in hand.

## Buyers

A cart operator or truck driver at work. Kitchen: cooks make their goods with Produce, a buyer
shows the routes it can drive, and Collect brings back the drinks on the chosen route.

## Builders

Turn 7 of three players with a new business developer at work. Build: press a house number,
then a marked square for its top left corner, and again to turn it; Garden plants at a house
without one. Jumping here from Hire shows what acting would close.

## Managers

Turn 26 with a local or regional manager at work. Expand: New restaurant, or press one of the
chain's own restaurants to move it when the manager may. Also used for the drive-in doors and
an airplane campaign beside the map.

## Payday

Turn 6 at payday. Press anyone to let them go before the salaries are paid; the button says
what is owed after the discounts. The last dinnertime's deliveries stand under the panel with
See the bills.

## Deliveries

Turn 26 at payday, after a busy dinnertime: five houses served, most wanting two or three
items, and one house nobody could serve. The dinnertime summary stands in the turn panel first:
each chain's houses and takings, and Continue, which leads to payday and flashes the Last
dinnertime note. Press a delivery in the strip to see the drives, the
quotes and the bill on the map; house 10 had three chains in reach and a tie settled by
waitresses.

## Price ranges

Turn 25, restructuring, with pricing staff in every chain and two slots under each CEO. While
the structures lie face down the other chains' pills and guest checks show the prices they
could charge: Vera and Mel $9–$10 (a pricing manager each), Alice $7–$10 (a discount manager).
Their waitress chips run from none to all they could play (Vera 0–1, Mel 0–3). Your own pill shows $9 and one waitress, those of the draft. Send the errand boy to the beach and the
luxuries manager to work and it reads $19. Once the structures open, every chain shows one
price again.

## Late game

Turn 12 of five players: the full map, long company structures, eternal campaigns and the five
seat pills on a phone.

## Two players

Turn 6 on the two-player map.

## Three players

Turn 6 of three players.

## Game end

A finished four-player game: the end panel ranks the chains by cash, and nothing on the map can
be pressed.

## One card at work

Twenty-two positions, one for each card that acts in the working day, named for the step of the
day and the card ("Kitchen truck driver"), and three more for buyers with two restaurants. Each is the first working day of four players: Alice
is to move with her CEO, that one card at work and $15, and nobody else has any staff. They are
set up by hand, so the history starts empty; Undo works from the first action on. The CEO's one
hire is open in every one, and the rail shows the card's step with work in it.

- **Hire recruiting girl, Hire recruiting manager, Hire hr director.** The Hire step counts 2,
  3 and 5 hires. The third hire in one turn brings the hire 3 milestone and two management
  trainees.
- **Train trainer, Train coach, Train guru.** An errand boy, a kitchen trainee, a marketing
  trainee and a management trainee wait on the beach. Train counts 1, 2 and 3 trainings; the
  coach and the guru can spend them all on one person (errand boy to truck driver, or to
  zeppelin pilot). The first training brings its milestone.
- **Advertise marketing trainee, Advertise campaign manager, Advertise brand manager,
  Advertise brand director.** No campaign is on the map yet. The trainee places a billboard for
  up to 2 turns, within 2 tile borders of the restaurant by road; the campaign manager a
  mailbox or a billboard for up to 3 turns, within 3; the brand manager an airplane from the
  edge of the map, or anything smaller, anywhere, for up to 4; the brand director a radio as
  well, for up to 5. The first billboard, and the first campaign for a kind of food or drink,
  bring their milestones.
- **Kitchen kitchen trainee, Kitchen burger cook, Kitchen burger chef, Kitchen pizza cook,
  Kitchen pizza chef.** Produce makes 1 burger or pizza (the trainee's choice), 3 burgers, 8
  burgers, 3 pizzas, 8 pizzas. The first burger and the first pizza bring a cook each.
- **Kitchen errand boy.** Brings one drink of any kind, chosen in the panel, with no route.
- **Kitchen cart operator, Kitchen truck driver, Kitchen zeppelin pilot.** Press the buyer to
  see where it can go. The cart and the truck have four routes from the restaurant and pass
  two sources at most (2 and 3 drinks from each); the zeppelin has fifteen flights and passes
  up to five sources (2 drinks from each). Collect brings the drinks into the stock.
- **Kitchen cart operator two restaurants, Kitchen truck driver two restaurants, Kitchen
  zeppelin pilot two restaurants.** The same three buyers with a second open restaurant on the
  far side of the map, set where routes leave from both. The cart has eleven routes, the truck
  seventeen and the zeppelin thirty-two flights; each route's line starts at the door of the
  restaurant it leaves from, and a flight starts over that restaurant's tile.
- **Build new business developer.** Eight house numbers are left; Build places a house, or a
  garden at one of the houses without one.
- **Expand local manager, Expand regional manager.** New restaurant: the local manager's goes
  within 3 tile borders of the first by road and opens at the end of the turn; the regional
  manager's goes anywhere and opens at once, and the regional manager may move a restaurant
  instead.
