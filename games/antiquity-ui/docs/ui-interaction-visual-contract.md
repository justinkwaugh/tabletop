# Antiquity UI interaction visual contract

What the table shows while a player decides, and which showing wins. Terms are the rulebook's; a _place_ is one of the two things the table can show, a player's cities or the countryside.

## Visual intents

| Intent                         | Trigger                                                        | Emphasized                                                                                                                                                     | Unaffected                                   |
| ------------------------------ | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| Piece in hand                  | Choosing a building, house or storage to build                 | The piece at its real size: a ghost under the pointer, or laid down with a white edge and its keys beside it; its cost in red in the stock                     | Buildings that stand, and goods not paid     |
| Laying out a storage           | Choosing the storage                                           | The first corner filled, then the squares that can be the corner across from it                                                                                | Squares too far away                         |
| Man to send                    | Building phase with a man free                                 | A white mark on every building that can take a man                                                                                                             | Places for men that cannot be filled: dashed |
| Building looked at             | Pressing a building, in anyone's cities                        | A white edge on it, and its card in the panel                                                                                                                  | Everything else                              |
| Rearranging                    | Santa Barbara's gift                                           | The building taken out follows as a ghost; the ones beside the city stand in the panel                                                                         | Men and their marks, which are hidden        |
| Moved piece put back           | Putting one down while rearranging                             | Its turn key beside it                                                                                                                                         | Everything else                              |
| Graves to clear                | A manned Hospital                                              | Every grave edged in white                                                                                                                                     | Buildings without graves                     |
| Graves to dig                  | A famine, or land that ran out                                 | Empty squares left to choose washed light, or squares on buildings edged in white with the houses dark; graves without a choice, and chosen ones, edged in red | Houses, which take no graves                 |
| Something to build on the land | Choosing a producer, inn or city                               | Every hex it can go to; for a producer with the goods it would give; the chosen one drawn as it will stand, edged in white                                     | The land out of reach, which steps back      |
| Land to clean                  | A manned Alchemy                                               | The hexes that can be chosen, and the ones the choice cleans                                                                                                   | Clean land                                   |
| Hexes to pollute               | The pollution phase                                            | Empty hexes in reach; the chosen ones already dark with a skull                                                                                                | The land out of reach                        |
| Counter to explore             | A manned Explorer                                              | The counters in reach                                                                                                                                          | Other counters                               |
| Harvest order                  | Pressing one's own producer with a choice to make, at any time | Its goods, numbered in the order they go: bright where the player chose, faint where the rule does                                                             | Other producers                              |
| Harvests to check              | Nothing left to build or clean in one's own countryside turn   | Every producer of one's own with a choice to make, edged in white and numbered the same way, until the player ends the turn                                    | Everyone else's producers                    |
| Zone of control                | A player's key beside the map                                  | Its outline in the player's color                                                                                                                              | Terrain and pieces                           |

Pointer, touch and keyboard press the same things on the map, and what stands in a city: each is a button. An empty square of a city, or one chosen for a grave, takes a mouse or a finger only.

## Placing

A press places. A yes is asked for only where a press does not settle the matter, and always beside what it is about, never in the panel.

- **In a city**, a piece that is the same every way round is built by the press that places it. One that can be turned is laid down first, with two keys beside it: turn, and the yes that builds it. A press on the piece turns it as well, a drag moves it, and a press elsewhere lays it there. A storage is laid out from corner to corner, by two presses or one drag, and then has the yes.
- **On the map**, a mouse shows what will stand on a hex by pointing and the keyboard by its focus, so there one press builds it. A finger's press puts it down, with the yes beside it. What lies there waiting is built by the yes alone: another press on it changes nothing, and a press on another hex moves it. A fishery lies across the hex pointed at and the shore hex next to it that the mouse is nearest to; a finger moves its second half with a press on another shore hex.
- **Graves** get the yes beside the last one, once all are chosen, as well as the panel's button. A single grave has it too: a press on another square moves it there, and a press on it takes it away.
- **Hexes to pollute** get the yes the same way, a single one too.
- **Exploring** always waits for the yes, since what is seen cannot be undone.
- **Rearranging** puts a building down with a press or a drag, on free squares where it fits, and otherwise pushes aside what is pressed. A building takes along the graves that lie on it, but not one that was taken off it before. The building last put down has a turn key. The panel keeps the whole order.
- Something the player cannot pay for can be tried out, but has no yes, and the panel says so.
- The keys are as large on the screen at every zoom. They stand over the piece, or under it at the top edge, and hold still while it is turned about.
- The panel's own button, to finish the cities or end the turn, waits while a yes does.
- The list of buildings reads as a price list: the piece, its name and use, and its price in a column headed **Cost**. The heads stay in sight while their part of the list goes by. What the player cannot pay for steps back and says how many goods are short. On a phone the pieces lie on the bare table, elsewhere on the panel's label.
- **Undo** after a piece is placed puts it back in hand, and one that can be turned back where it lay, so it can go elsewhere at once.
- `R` turns the piece in hand too.
- **Restart turn** takes back all a player did in their cities this round, or all they did in the countryside. It is there once that is two actions or more, and not when part of it is past undoing.

## On a phone

A game column under 780 px is a phone's. The panel lies between the header and the board, so what to do is read where the turn is, and Send men, Build and Trade stand right over what they change. The player's goods lie under the board, in the thumb's reach, as they are also what carts go out for. A phone on its side has both beside the board, the goods over the panel.

- The panel is only as tall as its decision, so the board has the rest. Within a step it keeps its height, so the board stays where it is.
- The way on (Finish, End turn, Store and the like) is in the panel's top right corner, with the title and what is said running around it. A title has to fit beside it. It gives way while something is in hand to place. On a phone on its side it is at the foot of the panel, always in sight.
- Beside the cities, Others opens a choice of player and shows that player's cities; with one opponent, Theirs shows them at once. Yours leads back. A press beside an open choice only closes it.

- Nothing lies on the board. Its keys stand in a rail beside it, or under it where the room is taller than it is wide. The one exception is full screen, where the zoom keys and My land lie on the map.
- The map can be dragged past its edges, so any hex can be brought to the middle. It opens on the player's own land. After that it moves by itself only at a new step, or when a tool or a producer to put in order is chosen whose hexes are out of sight or too small to press.
- The zones of control and the painted or plain map are under Layers. Enlarge takes the map to full screen, and the header with Undo, the goods and the panel go along, so a turn can be played there.
- While carts go out, the goods are also what there is to build: each shows what the player has, less what is about to be paid, and in green the most a cart could bring.
- While cities are built, Send men, Build and Trade change what the board's place shows: one city with its marks for men, or a list to choose from. Each is named for what is done there. From the map they go there too, and none of them is lit while the map shows. Choosing a piece goes back to the cities, to one with room for it. An open deal, or a cathedral without its saint, shows its list whatever was chosen before.

## Player aid

The "?" at the end of the header opens every building, producer, inn, city and house with its cost, in any phase and in History View. It is there on a phone too, and in the enlarged map's header there. On a desktop the enlarged map has no header; Escape leads back to it.

- What this player cannot build again steps back, its cost with it. A building says Built, and a house only steps back. A building that can be built more than once stays bright and says how many stand; it steps back only when none are left.
- Costs are the ones this player would pay now, as in the list of buildings, with the houses San Nicolo gives away as free. A house whose foods or luxuries must differ says so here, which the list leaves out.
- The four kinds of producer come first under Countryside, each with the goods it can give. A farm costs one of the good it gives, and says so in words; with Biology at work it adds that one a round is free, whether or not that was used. How many stand is not said, as they go when empty. A fishery steps back when none are left.
- An inn and a city stand below them, in the player's color, with how many the player has. An inn never steps back and its line says that it needs a Brewery; a city steps back once the player has four.
- For a spectator only a building with none left steps back. Once a hotseat game is over the aid is that of the player whose cities are shown, and names them.
- It is there to read: nothing is chosen in it, and whether the player can pay is not said. What was in hand stays there while it is open, and no key reaches the table behind it. Close, Escape or a press beside it puts it away.
- Where a phone's header has no room for the phase beside its keys, the phase is left out whole.

`aidOpen` on the session says that it shows. The header sets it, and the aid clears it. No action, step or Undo changes it.

## Trade

- A good on one side of a deal is faint and disabled on the other, both ways, with the bank and with players. The rules do not forbid such a trade, so the logic still takes one. A good the other player was not seen to have can be asked for, and shows a 0.
- Trade is a list like the one of buildings: the Market, then every other player with the goods they were last seen to have. Whoever cannot be asked now stands back, with the reason.
- A Market without a man shows the same white mark as in the city, and a press there sends him. With him there, the Market changes two goods for one and anyone can be asked.
- Without him, only players whose own Market everyone could see when the round began can be asked. Accepting then sends a man of theirs, in the same press, and the offer says so before.
- A deal is always one slip, with what this player gives on the left and what they get on the right: while it is made up, and as an offer by either side. Goods go onto the slip from the goods under it and off it with a press.
- Changing the player a deal is offered to keeps what is on the slip. Changing to or from the Market empties it.
- The goods on the slip are taken off the stock in red, like a payment.

## Coexistence and precedence

- One tool is in hand at a time. Choosing another replaces it, and what had been placed with it goes.
- With a piece in hand, or while rearranging or digging graves, buildings cannot be looked at and men cannot be sent; their marks are not drawn.
- The harvest order takes the panel from whatever was there, and gives it back when it is kept or undone. Keeping it unchanged does nothing. It is the one choice offered out of turn.
- A rival's building can be looked at, but nothing can be done with it. Going to see another player's cities closes the card that was open.
- A building looked at takes the panel from any wait, but not from another decision about the player's own cities.
- Zones combine with everything on the map. Several can be drawn, each on the border of its land. Only where two run along the same border does the later one lie just inside, and the player's own never does.
- History View shows no choice at all, and the last thing done instead of a decision.

## Shared visual state

The **staged selection** (tool, saint, payment, corner, places, hexes, dealing, goods kept, rearranging draft) is what the player has chosen and not yet done. The session holds it. The board, the panel and the stock strip read it. It belongs to one decision, that is one round, step and player, and is empty in any other and in History View. An action by another player leaves it alone, since several players decide at the same time. Undo takes back its last stage before it takes back an action.

The **place** shown follows the step of the round until the player goes to the other one, and follows again from the next step on. **Whose cities** are shown, and on a phone **which city** is in front, have the same lifetime. A phone's **shelf**, the list that takes the place of the cities, lasts as long as the decision. None of them is part of a decision, and Undo leaves them alone.

The **painted or plain map** is a saved preference and changes no meaning.

## Render ownership

- The city stage draws pieces, then what can be pressed, then men, graves, the squares open to a grave, and the piece in hand with its keys on top. Squares open to a grave lie over buildings, because a full city has nothing else to choose.
- The map draws the ground, then what stands on it, then the veil over land out of reach between counters and producers, then zones, choices, the press areas, and last the yes.
- Arrivals (another player's new producer, city, inn or pollution) are drawn by the map before the state holds them, and only while their action plays. Each piece fades in by itself, never the group they lie in.
- Goods in flight belong to the table, over everything, because they leave the map for the cards and the stock. While the map fills the screen they are drawn inside that window, which would hide them otherwise.

## Men and pieces

- Men start each round where they stood at the end of the last. A producer's man is still in the field and his cart empty; one who built an inn or a city is back at his cart.
- A white mark sends a man. A press on a man takes him back, until his work was put to use.
- A man sent to the Faculty of Theology brings the cathedral to the front, chosen, with a key on its crossing to raze it. A press on the cathedral shows the same key at any time it can be razed. The key goes away with a press on the cathedral, and nothing else waits for it. Undo takes the man back.
- Every building is the scanned piece, turned as it lies, lettering and all. A storage is laid out of the scanned two-square pieces.
- Each saint has an emblem of ours, since the published game has none. It is printed on the cathedral in the ink of its word, and stands beside the name wherever a saint is named.
- Without a city there is none to show: Cities, Your cities and the player's card are disabled.

## Verification scenarios

Each has a position of the same name in the harness, under Scenarios.

| Scenario                                             | Expect                                                                                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| City building: choose the Market, press a square     | The Market is built; Undo puts it back in hand, and again puts it away                                                           |
| City building: choose the Cart shop, press a square  | It lies there with a white edge and two keys, its wood red in the stock; it turns under a press and is built by the yes          |
| City building: choose the Storage, press two corners | A storage between them; the panel says how many goods it keeps                                                                   |
| Market offers: open Trade                            | Two offers, one that would send a man; only GrainAndGlory77 can be asked; a man sent to the Market opens all three               |
| Four cities, on a phone                              | One city at a time, the others small beside it; with a piece in hand, cities without room for it are faint                       |
| Four cities countryside, on a phone                  | The map opens on the four cities, drags past its edge without placing anything, and keeps the header and the panel when enlarged |
| Cathedral choice                                     | The yes beside the cathedral waits for a saint                                                                                   |
| Theology raze: send a man to Theology                | The cathedral's city comes to the front, the cathedral edged in white with Raze it on it                                         |
| Countryside three players, as a player who waits     | The title is the name of the player at work on their color, then the word turn; a long name is cut short                         |
| First city                                           | Cities is disabled until the first city is founded                                                                               |
| Countryside, on a phone                              | A second press on a building put down leaves it waiting; the yes builds it                                                       |
| Hospital graves: send a man to the Hospital          | Graves become pressable, and one press clears one                                                                                |
| Santa Barbara: rearrange                             | The order cannot be kept until everything is back                                                                                |
| Graves on buildings                                  | The last empty square is taken in red without a choice; buildings other than houses are open                                     |
| Four cities countryside: choose the grain farm       | Numbers on every hex it can go to; My land brings the four cities close                                                          |
| Alchemy clean                                        | The hexes a press would clean are edged                                                                                          |
| Pollution                                            | Hexes turn dark under the pointer and stay so when chosen; the yes stands by the last                                            |
| Countryside: end every turn                          | Goods fly from their hexes to their owners; the player's own go to the stock                                                     |
| Countryside: press ?                                 | Market bright with its wood; Granary dim and Built; Cart shop bright with 3 built; houses 1 to 5 dim                             |
| Any position with history: step back and forward     | No choice is offered; what had been staged is gone on return to Live View only if the decision has passed                        |
