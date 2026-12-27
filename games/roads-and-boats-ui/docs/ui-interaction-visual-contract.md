# Roads & Boats UI interaction visual contract

What the map and the ground show while a player decides, and which showing wins. Terms are the rulebook's. A _choice_ is a place on the map that a press takes now. The _ground_ is one tile seen from the side: the houses and pieces on it stand against the sky, its goods lie on it. It lies over the lower edge of the map on a phone, and beside the map elsewhere. The _foot_ is the row under it with the transporters or stations of the phase and the button that ends it.

## Visual intents

| Intent              | Trigger                                                                                                                                         | Emphasized                                                                                                                                                                         | Unaffected                                     |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Work to do          | A phase with something left to do, and nothing in hand; boats that a dried up sea leaves on land                                                | A white edge on every tile where the player can still produce, move, build or save something; the same as cells in the foot, each on its own terrain, with a check once it is done | All tiles keep their light                     |
| Tile looked at      | A press on a tile without a choice, or a phase with work on one tile only                                                                       | A black frame with a white rim on it, and the ground is that tile                                                                                                                  | Marks of work to do                            |
| Transporter in hand | A press on it, on the map, in the ground or in the foot                                                                                         | A white rim on it, and its cell pressed in; in the ground it stands large on its load, and the goods it can take or leave have a white rim                                         | Transporters of others                         |
| Choice on the map   | A transporter in hand that can go somewhere, a home to choose or to move, a bank for a load, a launch or a building, a place to drop or flee to | A white edge on every tile with a choice; the rest of the map in shade, except the tile it starts from; the steps it takes, in a disc                                              | The ground                                     |
| Spot on a tile      | A choice with more than one place on the same tile, or one that asks for a bank                                                                 | A disc on each place                                                                                                                                                               | Tiles with a single choice: the edge is enough |
| Line to build       | Building on the tile looked at, with roads, power lines, walls or walls to break chosen in the ground                                           | Every line that can be built, dashed as it would lie, with a disc that shows its price                                                                                             | Lines that stand                               |
| Held up             | Somebody ahead in the order may still come to the tile                                                                                          | A dashed grey edge and a clock in place of the white one; after a press, a slip over the ground says who, and why, and offers to wait or to play elsewhere                         | Choices elsewhere                              |
| Exchange            | Exchange pressed at another player's transporter                                                                                                | The goods of both in the ground, one row each, and what is asked for and given beside them                                                                                         | The map                                        |
| Yield of the turn   | A turn has begun and the player has done nothing in it yet                                                                                      | A paper tag "+n" on each pile that the land or the factories added to                                                                                                              | Everything else                                |

Pieces, spots, lines and tiles take a mouse or a finger. Everything that can be done in the ground or the foot is a button, and each transporter with work left is a button there too.

## Pressing the map

- One press does what it shows: it drives, builds the line, settles the home. Nothing asks for a yes, since Undo takes it back.
- A press takes the nearest line, then a spot, then a transporter of the player's own, then the tile. Pieces and spots count only where a tile is at least 96 px wide on the screen for a finger, or 60 px for a mouse. Below that a press is about the tile.
- A tile with one choice takes it wherever it is pressed. One with several, too small to press apart, comes closer first.
- The map says that it can be pressed, so two quick presses never open full screen.

## Coexistence and precedence

- Choices win over work to do: with a choice on the map only tiles with a choice have an edge. Taking it, Undo or a press beside it that puts nothing in hand brings the edges of the work back.
- One thing is chosen at a time. Going by train, dropping a good, moving home and a building with a question left each replace the choices of the transporter in hand.
- A bank asked for wins over everything a press could mean on that tile.
- The tile looked at combines with work to do and with lines. With a transporter in hand the frame is on the tile it stands on.
- A look at a tile can take the ground from any decision: the lots, the order, the trade, the bricks. A second press on the tile or Close in its ground gives the decision back, wherever there is one to go back to.
- With no tile looked at and nothing in hand, the ground beside the map rests on the player's home, or on the first of their transporters. On a phone there is none, and the map has its room.
- Held up replaces the white edge of the same tile; another choice on that tile that is free keeps it. A line is held up by who may still come to the tile across it, and what a docked boat builds or pays for by who may still come to the sea beside it. The player's own manager is held up by nobody.
- What the slip says after a press on a tile held up stands beside every other choice: the transporter, the train or the good to drop stay chosen. It goes when nobody is in the way any more, when anything else is chosen or looked at, and first of all with Undo.
- While pieces move, no edge, shade, disc or line is drawn. They come back with the state they belong to.
- An exchange takes the ground of its tile from production and building until it is asked for or turned away from.
- Another player's question for an exchange or a trade is a slip over the ground, whatever the ground shows. Slips never cover each other.
- The lots, the order of play, the news of a flood or of a sea that dries up, and the end of the game are a sheet of cardboard in place of the ground, and leave the map as it is.
- History View shows no choice and no work to do, and what was done instead of a decision. A tile can be looked at there.

## Shared visual state

The **staged selection** (transporter in hand, bank, job, mode, payer, fare, drops, bid, boats to give up, a press held up and the rest) is what the player has chosen and not yet done. The session holds it, and the map, the ground, the foot and the prompt read it. It belongs to one decision, that is one turn, step, player and phase. It is empty in any other and in History View, and starts empty when the same decision comes back later in the turn. An action or an Undo by another player leaves it alone, since everybody plays at once. A choice that the player did not make, like the only transporter for an exchange, is no stage. Undo takes back its last stage before it takes back an Action, one drop at a time, and then puts the transporter of that Action, or the boats given up, back in hand.

The **tile looked at** has the same lifetime. After an Action of the player's own, a Redo too, it follows the transporter that did it, or the boat that took it in. It is no choice, so Undo passes over it. While something moves, a press changes neither.

What **goes on** after an Action of the player's own, within the same decision: the transporter in hand and its bank, the factory at work, who pays, the kind of line that is shown, and who the trade is with. None of it is a stage, so Undo passes over it.

The **pieces** on the map run ahead of the session's state while they move, so that they arrive before anything else changes. Only the animator writes them, and they are the session's state again when it is done or cut short.

The **arrangement** says where everything on a tile stands, and how large. The drawing, a press on a piece and the animator all read the same one. It is worked out from the pieces and from the arrangement before it, so what stands somewhere keeps its spot: whoever arrives goes round it, a new building moves only what it would cover, and when one of two alike is loaded the other stays. A tile that fills up is drawn smaller, and never laid out anew. Undo and steps through the history bring back the spots a tile had. The map desk keeps it for as long as the table is open. It is not saved, so after a reload everything is laid out afresh.

The **close-up** belongs to the decision that asked for it, and ends when the whole map is shown. **Full screen** and the **folded side column** belong to none. All three are about the view, and are not undone. On a phone the map moves by itself only when the player's own choice changes, never because of what others do. It then shows the tile in question and as many of its choices as fit above the ground, the nearest first, and does not change its scale.

## Render ownership

- The map desk decides what is marked, and gives each press its meaning; the board only draws. The order that matters: ground, ways, shade, edges and the frame, buildings, homes, transporters, goods, moving pieces, discs. Edges lie under the pieces so that a full tile stays readable, and discs over them because they are what is pressed.
- Transporters under way are drawn by themselves, never within the group that stays behind.
- With a transporter in hand, the player's other transporters that it can take goods from stand in the ground beside the banks, with their goods to press. That is the only way to hand goods over at sea.
- The ground is drawn from the state and the desks, by one component for each thing it can be about. What stands tall at its right reaches into the sky, and nothing else is laid there.
- The ground and the foot never repeat a choice that the map takes, except the transporters that are left to move and, for the flood, those to save or to save goods with.
- While the map is dragged or pinched its own buttons go. The ground stays.
- Boats to give up are chosen in the foot, since keeping them is the answer to nothing chosen. The button that ends it says which it is.

## On a phone

- A game column under 780 px is a phone's: the turn, the prompt with Undo and Redo, the map, and the foot. The ground lies over the lower edge of the map, so the map keeps its size whatever there is to do, about two thirds of the screen.
- What is pressed or scrolled in the ground, or in the wonder opened over the map, is not meant for the map under it. The sky between the houses is the map's.
- The history buttons are always in sight, in a row of their own above the turn.
- A phone on its side has the ground and the foot in a column beside the map, and the side column folded away.
- The wonder is a button on the map that shows the bricks laid, and opens it.

## Verification scenarios

Each has a position of the same name in the harness, under Scenarios. "Automated" ones are in `tests/`.

| Scenario                                                   | Expect                                                                                                        | Checked   |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------- |
| Movement: choose the truck, press the tile beside it       | White edges and steps, the rest in shade; it drives and stays in hand; Undo puts it back in hand where it was | Automated |
| Production: make boards and a coin                         | The ground goes on to the next factory, and says when nothing is left                                         | Automated |
| Building: look at a tile, choose Walls                     | Dashed walls with their price; a press builds one and leaves the others                                       | Manual    |
| Break a wall                                               | The wall of another player is a line to break                                                                 | Automated |
| Wait for others: choose a transporter                      | Grey edges with a clock where somebody comes first; a press there names them, and Undo takes that back        | Automated |
| Ask for an exchange, Answer an exchange, Ferry for another | Only the two transporters in the ground; the goods pass when it is accepted; Undo takes the question back     | Automated |
| Share a manager                                            | The owner is asked first, and the others' tile has a clock until then                                         | Automated |
| Retire for truck: give up the donkey with geese            | The map asks for the bank where its load stays, then the truck can be made                                    | Automated |
| Launch raft, Choose ore                                    | The question left is asked for before anything is done                                                        | Manual    |
| Leave the pastures: choose a donkey, then Move home        | White edges where it can flee, Undo puts it back in hand; then the tiles where the home can go                | Automated |
| Save goods: load the raft                                  | The raft counts as work left until it is full, and only then the button to end is black                       | Automated |
| Give up boats: choose both, Undo, give one up              | The button says how many go; Undo takes back the last one chosen; the other goes                              | Automated |
| Exchange in order: ask for a good                          | A slip says that the player has to finish moving first, and Ask is off                                        | Automated |
| Fly a plane: drop three goods, Undo twice, fly, Undo       | One drop is left after two Undos; the plane is back in hand after the third                                   | Automated |
| Movement: Undo and Redo a drive                            | The truck is in hand again, and the tile it went to is looked at                                              | Automated |
| Turn five: step back and forth, then to the present        | No choices in between, and every piece where it was                                                           | Automated |
| Movement: press other things while the truck drives        | Nothing about the look or the hand changes until it has arrived                                               | Automated |
| Any position, on a phone: press a small tile twice quickly | The tile is looked at or comes closer; full screen does not open                                              | Manual    |
| Movement, on a phone: unload one, load one, unload all     | The buttons in the ground act, and the truck stays in hand                                                    | Automated |
| Movement, on a phone held sideways: fill the screen        | The ground keeps its width beside the map, and its buttons act                                                | Automated |
| Turn five, on a phone: step back                           | The history buttons are always there, and the map stays in place                                              | Automated |
| Movement: drive onto a full tile, build where goods lie    | Nobody makes way for who arrives; a building moves only what it would cover                                   | Automated |
| Lots, trade, bricks, plants, order, end: look at a tile    | A second press on the tile, and Close, both give the decision back; also on a phone held sideways             | Automated |
| Lay bricks, Building: a transporter that carries another   | It lays a brick, and builds                                                                                   | Automated |
| Share a manager, with everybody else ahead                 | The manager is put to work, and only the factories wait                                                       | Automated |
| Building: pay for a bridge from the other bank             | The payer chosen pays                                                                                         | Automated |
| Building: a boat docked beside a sea that others may reach | A slip names them, and Wait waits                                                                             | Automated |
| Building: another player undoes an Action                  | What is in hand stays there                                                                                   | Automated |
| Movement: two rafts of one player at sea                   | The goods of one are in the ground of the other, and go over with a press                                     | Automated |
| Leave the pastures: step back over the flood and on again  | The old land and what stood on it, then the new                                                               | Automated |
| Movement, on a phone held sideways: scroll the wonder      | It scrolls, stays in sight, and the map does not move                                                         | Automated |
| Take the train, on a phone: By train                       | The map moves until the stations that fit are in sight                                                        | Manual    |
