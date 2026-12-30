# Horseless Carriage UI interaction visual contract

What the table shows while a player decides, and which showing wins. Terms are the rulebook's.

The table is a wall in a company's color with four fixed parts:

- The **rail** on top: whose turn it is, a truck that drives through the eight steps of the year, the time card, Undo and the player aid.
- The **poster**: the headline of the step, what to choose, and its buttons.
- The **stage**: one _place_ at a time, which is a factory, the market or the research tracks, and during their own steps the garages of the order of play or the race. The keys to the places hang from the rail above it, with the open one light on black as in the side column. A board passes under them; the others start below. They are away while a step follows by itself and in full screen.
- The **belt** at the foot: what the step is played with, such as parts, dealerships or cards.

Beside it at the left is the side column, as in every game: the history controls on top, then the tabs, then the companies' posters. It is black iron like the rail and the belt; only the table has a company's color. On a phone the history controls lie above the rail.

The wall has the color of the viewer's company, or of the company whose factory is shown. What can be chosen is marked in one color, the **pick color**: gold, and sky blue on the yellow wall, where gold would not show (`src/lib/definitions/rooms.ts`).

## Visual intents

| Intent               | Trigger                                                                 | Emphasized                                                                                                                                                                                                              | Unaffected                                              |
| -------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Piece in hand        | Choosing a station on the belt                                          | The station at its real size as a ghost under the mouse, where it fits                                                                                                                                                  | What stands on the floor                                |
| Part off the belt    | Dragging a part from the belt                                           | The part under the mouse, or above the finger, at the size it has on the floor; over the floor, the place where it would lie                                                                                            | What stands on the floor                                |
| Planned piece        | Placing a station or an arrow                                           | A blueprint with a white dashed edge, for everything new this year, until it is built                                                                                                                                   | What stood already                                      |
| Chosen station       | Placing or pressing one                                                 | A thick edge in the pick color, with its keys beside it: turn, flip, take away, and an arrow of each color it can have                                                                                                  | Other pieces                                            |
| Arrow to place       | Choosing a color, or placing a station that needs it                    | The free squares around the station, on paper whatever the color, each with a small arrow in it; other pieces step back                                                                                                 | The floor                                               |
| Fault in the plan    | A placement that breaks a rule                                          | Red over the pieces it concerns, and the reason on the poster                                                                                                                                                           | The rest of the plan                                    |
| Step still missing   | A plan that is right as far as it goes                                  | An orange dashed edge and an orange tag on each piece that waits for another, saying what for; on a phone only the chosen piece has its tag. The poster says it in full for the chosen piece, or for the only one       | The rest of the plan                                    |
| Floor to lay         | The year's floor in hand                                                | The outline of everywhere it can go; the floor itself with a white dashed edge                                                                                                                                          | Stations                                                |
| Plan handed in       | Handing in a plan                                                       | The plan stays a blueprint, seen by its own player alone                                                                                                                                                                | What everybody can see                                  |
| Somebody’s factory   | Pressing another company’s poster                                       | That company’s headline and wall, who runs it and how far they are, and on the belt their dealerships and stations; one button returns to the step, and pressing one’s own poster returns to the place looked at before | The player’s own step and plan, which stay as they were |
| Marker to move       | Research                                                                | On the belt: the player's own next step on each track, and their assembly capacity. Anyone's marker is moved on the tracks                                                                                              | The tracks, which show where everyone stands            |
| Marker aimed at      | The mouse or the keyboard on a marker, or on one's own step on the belt | The marker raised with a paper edge, and an arrow to a faint copy where it would come; each marker keeps its own room, so a neighbor never answers                                                                      | Every other marker                                      |
| Markers of a card    | A tap on a card of a track, on a phone or any touch screen              | A paper edge around the card, and a large key for each marker on it that can move                                                                                                                                       | The belt, where one's own step takes one press          |
| Level out of reach   | Always, on the tracks                                                   | The card is dark until the player has access                                                                                                                                                                            | Markers                                                 |
| Niche to sell in     | Sales                                                                   | A frame and a tag with the earnings, in the pick color; every other niche steps back                                                                                                                                    | Windows and axes                                        |
| Chosen niche         | Pressing one                                                            | One outline alone: the window, in the player's color with a white rim; a black tag for this sale and a white one with a plus on each niche in it that could earn more later                                             | The market around it, darkened but still to be pressed  |
| Quadrant to choose   | A card in hand                                                          | Each quadrant framed in the pick color, with its number                                                                                                                                                                 | The niches, still readable                              |
| Card at a quadrant   | Choosing the quadrant                                                   | The sparks the card would add, in their colors with gold marks                                                                                                                                                          | Sparks that lie there                                   |
| Garage to take       | Setting the focus                                                       | The number over every garage that is free, on gold; its shutter lifts a little under the mouse                                                                                                                          | Garages of others                                       |
| Garage taken         | Somebody takes one                                                      | The shutter goes up over their car, which rolls forward and lights its lamps; the name stands on the step below, never over the car                                                                                     | Garages still free                                      |
| Change on the market | A sale, new demand, or a year that closes                               | What was sold fades from its niche; another player's sale also shows what it earned. New demand and a closing year frame each niche that changed in gold, briefly                                                       | Niches that did not change                              |

Pointer, touch and keyboard choose the same things: niches, quadrants and markers are buttons. Squares of the factory floor take a mouse or a finger only.

## Building

- **A press places.** A station goes over the pressed square, as near the middle as it fits. Where it cannot go, the poster says there is no room.
- **A drag from the belt places too.** With a mouse in any direction; a finger pulls the part up, as sideways it rolls the belt. It comes to lie in the nearest place with room for it. Let go off the floor, it goes back.
- What is placed is a plan until it is handed in. It can be dragged, turned (`R`), flipped (`F`) and taken away (`Delete`), and its arrows go along. Undo takes back one piece at a time, placed or taken away. Moving, turning and flipping are no steps of their own: Undo passes over them, and what it goes back to has the piece where it was moved to. Start over empties the plan and its steps, so Undo does not bring them back.
- **A check mark beside the piece keeps it where it is**, first in the row of its keys, as does `Enter` or a press anywhere else. The year's floor goes where the first press puts it; until then it is previewed under the mouse. From then on only a drag moves it, so a press elsewhere never does.
- **Mirroring swaps left and right as seen**, whichever way the piece is turned, and leaves it where it lies. Where the mirrored floor would open its loading bay onto the factory, the key is dim and a press on it says so. Turning may shift the floor a square or two, never across the factory.
- Placing a station that needs an arrow goes straight on to the arrow, whose free squares are lit. Red is for what is wrong alone, so the squares are never in the color of the arrow.
- **Finish building** hands in the whole plan with one Action. It stays off while a rule is broken or the year's floor is missing, and a press on it then names the first reason.
- A plan is kept in the browser until it is handed in, so a reload does not lose it. Undo of handing it in lays it out again, to be changed. A harness scenario starts clean every time it is opened.
- A plan that waits for players ahead can be taken back with **Change my plan**. One that comes back lies there as it was, with the piece that is gone marked in red.
- The keys beside a station or the new floor keep their size at every zoom, on the side where they cover least. They are always wholly in sight and never under the zoom buttons, however far the view is zoomed or pushed; while a finger pushes it they stay with their piece, and only a piece out of sight takes them along.

## The rest of the year

- **Research**: one press on the belt moves a marker: the player's own by the technology it opens, a rival's by its key.
- **Focus**: one press on a garage gives the Gantt charts for it. Keeping them is a button of its own. The words are garages, building first and selling first; the rulebook's engineering and sales focus are not used on screen, and a signboard under the row points both ways.
- **Sales**: a press on a niche chooses the dealership that earns most there and lays its window where it leaves most to earn later this year. The gold frames go, so that the window is the only outline. **Other window** goes through the places that leave other buyers, never one that reaches only part of what another does, and is absent where there is one such place. A drag from anywhere on the window lays it wherever the rules allow, as long as the niche stays in it. Where the window lies is no step for Undo, which brings the gold frames back. Selling is a second press, on the button.
- **Demand**: a card, then its quadrant, in the market itself. Another card keeps the quadrant.

## Steps that follow by themselves

Offices, Closing and Expectations ask nothing of anyone. Each is shown once its changes have been drawn: the brochures printed, the race for the most money with the time card, and the track that leaves the market with the one that comes in. It stays until the player presses **Continue**; nothing hurries them. An Undo of such a step takes its showing away, as does the next year, and the history never waits on one (`src/lib/model/interludes.svelte.ts`).

## What moves

Changes are shown before they are true, by `src/lib/animators`:

- `MarketScenes`: a niche that changed goes, changes and comes back, starting with the cheapest segment. Windows and cards come in first and leave last. An axis changes the same way.
- `TrackMarkers`: markers and minimums slide along their track.
- `GarageDoors`: a shutter goes up over the car of whoever took the garage. Once all have chosen, those that are left open one after the other for whoever kept their charts, and the whole order stays on view for a second before the building begins.
- `RaceDrive` (`src/lib/race`): the cars line up at the left and drive to where their owners’ money takes them. All go at the same speed, so the poorest stops first, and each shows its sum as it stops. The winner’s lane lights up and the poster names them once all stand still. A race is driven once, not again on coming back to it, and not in the history.
- `FactoryArrivals`: another player's new pieces come in one after the other. One's own are there already.

Stepping back, or through the history without playing it, takes no more than a fifth of a second.

## The view of a board

- The factory, the market and the research tracks all zoom, with a pinch, the wheel or the buttons beside them, and fill the screen.
- The view stays where the player put it while pieces are chosen, dragged, turned and confirmed, even as the edge of the floor moves. Only two things change it: another factory, which is shown whole, and a new floor to be placed, for which the board zooms out to everywhere it can go.
- The word on what becomes of a track lies beside it, never on it.

## Words and history

- Prompts are plain sentences that say what to choose, in two lines at most on a phone. Buttons name what they do: Place new floor, Finish building, Confirm, Pass. A step has the same name on the rail, in the history and in the player aid.
- The history is one section for each year, newest first, with its heading held at the top while the year scrolls by. Each step is a slip of paper with the step's icon and name (`src/lib/history/EntrySlip.svelte`).
- On a slip each player has a row, with the name at the left and what they got at the right as pictures and numbers. Where everybody gets the same kind of thing, as in Focus and Offices, each has a column instead. Players who built the same share a row, and those who built nothing come last (`src/lib/history/gathered.ts`).
- The same slips lie on the belt as tickets while others play, and while looking back.

## On a phone

A game column under 780 px is a phone's. The browser’s own bars leave about 660 px of its height, so the board comes first: it gets at least two fifths of that. From the top: the rail, one row with the companies' posters, small, and the keys to the places, the headline running on into the prompt, two lines in all, the board, and a low belt with the step’s buttons one over the other at its end.

- A poster opens that company's factory. The button at the end of the belt leads back, as do the keys.
- The belt is pushed along with a finger. With a mouse it rolls with the wheel or the arrow at its end, which shows only when there is more.
- The small posters show the company by its color and piece, its money, and in the corner whether the table waits for it. Names are on the posters in the side column and in the prompt.
- On its side the step stands beside the board, without its headline, and the buttons lie under the belt.
- A button at the end of the belt says how many cars are sold and for how much; which ones is on the board.
- Text on the market is larger.
- F mirrors the piece in hand or placed last; with nothing to mirror it opens full screen.
- Full screen takes the step along, on a desktop too, so a whole turn can be played there.

## Coexistence and precedence

- One thing is in hand at a time: a station, an arrow, the floor, or a chosen station with its keys.
- Red goes over orange, and both over the pick color. While an arrow is placed or a piece dragged across the floor, no tag shows.
- What others do leaves a plan, a chosen niche or a card in hand as it was, as long as it is still that player's decision.
- Looking at another factory, the market or the tracks does not touch the plan, and neither do its keys (`R`, `F`, `Delete`) meanwhile. Somebody who only watches keeps the headline of the step until they press a poster; the factory on view has a tag with its owner until then. The next step of the year leads back to where it is decided.
- History View shows no choice at all, and what had just happened instead of a decision.
