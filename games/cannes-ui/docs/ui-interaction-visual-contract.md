# Cannes UI interaction visual contract

What the map and the desk show while a player decides, and which showing wins. Terms are the rulebook's. The _desk_ is the light table under the map, or beside it on a phone held sideways: what to do now, the week schedule and the _key_ that leads on. A _place_ is where a tile, a rod or a cigar can go.

## The scene

The table is a cutting room. The head is a clapperboard that lies across the whole game: the take is the number of the turn, and the scenes of the turn that have played are struck through. The film runs out from under it, with sprocket holes on both sides, the map in one frame and the light table in the next. The clapperboard claps when an Action brings the next take, and at no other time: not when the game opens, and not on a step through history or an Undo.

- The week schedule is a strip of five frames: black film on the light table, film in the player's color in the side column. The player's name is on tape, gold for whoever acts.
- The slate counts the tiles and cigars left, the two ways the game ends. On a phone the count lies on a corner of the map. Tiles in the draw pile, the discards and the hands count together.
- The box office is a strip of film for each kind of movie: the countdown of a leader, then a still of the scene on its studio tile, both frames the same size. The hand has gone round once at 15, the most a movie can earn. It stands at the head of the side column, and as plain numbers on the desk where that column is folded or the table is narrow.
- A movie rises from Cannes as a frame of film. Other goods rise as they are.
- The marker lettering is for headings, scenes and the main keys. Prompts, names and everything read in a sentence are in Barlow.

## Visual intents

| Intent             | Trigger                                                                          | Emphasized                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Unaffected                       |
| ------------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------- |
| Tile in hand       | A press on a tile in the desk; the only tile left when one must be laid          | A gold edge round the tile, its name and what it does beside it, and a dashed gray hex on every place                                                                                                                                                                                                                                                                                                                                                              | The tiles that lie               |
| Tile on trial      | A press on a place, with a party that can be turned or a tile that ends the turn | The tile itself on the place with a gold edge, and the keys to turn and to confirm above or below it                                                                                                                                                                                                                                                                                                                                                               | The other places stay open       |
| Network            | The player may place or move rods, with no tile in hand                          | One white line round all the tiles that the player's rods and the cigars reach. From the first laid tile the desk shows the chart of the producing step with nothing to press: `3+1` people are three held and one that producing will bring. The tiles that can still be laid and the rods stand beside it, on a phone in the row of `Produce`                                                                                                                    | Everything outside the line      |
| Places for rods    | A rod left to place, or one lifted                                               | A dashed bar in the player's color, as the rod would lie                                                                                                                                                                                                                                                                                                                                                                                                           | Rods and cigars that lie         |
| Rods to move       | All the player's rods are out                                                    | Each rod that can move lies thicker, on a white mount, on top of all other pieces; the mount of the one lifted is gold                                                                                                                                                                                                                                                                                                                                             | Rods that hold the network       |
| Producing          | The producing step                                                               | All tiles the player cannot use lie in shade, with a gold edge on each industry tile that can work now. The desk shows the chart: every good and movie in its own place, with how many the player has. People, beer and chips are never pressed, so they lie loose without a box. One that the network can make shows its recipe with missing goods faint, on gold when it can be made now; one that it cannot make shows its whole recipe faint, without an edge. | Rods and cigars keep their light |
| Places for a cigar | A press on the golf club's recipe                                                | A dashed brown bar on every place, and the recipe on gold                                                                                                                                                                                                                                                                                                                                                                                                          | The shade and the gold edges     |
| Movies to release  | `Release` with more than one movie                                               | The movies side by side, on gold those that are released. The button says how many and for how much                                                                                                                                                                                                                                                                                                                                                                | The map                          |
| Thrown away        | `End turn` with more goods than the week holds                                   | The week schedule with what stays, and beside it what goes in a dashed box. A press on a good that stays throws it away and brings back the one chosen longest ago; a press on one that goes keeps it. `End turn` again ends the turn                                                                                                                                                                                                                              | The map                          |
| Ship sails         | The captain sends the pirate ship on                                             | Gold round every party it can sail to, the rest in shade except the party it leaves                                                                                                                                                                                                                                                                                                                                                                                | The ship                         |
| Tile looked at     | A press on a tile that offers nothing else                                       | A white edge inside the tile, and a note with its name and what it does                                                                                                                                                                                                                                                                                                                                                                                            | All of the above                 |
| Something made     | An Action that brings goods, movies or money                                     | The good rises from the tile that made it, movies and a ticket from Cannes, the ticket of a pre-release from the ship. When a price changes, the hand of its countdown moves with the Action                                                                                                                                                                                                                                                                       | The shade stays as it is         |

Gold is for what a press takes now or has taken. White is for rods to move, and for what is only shown. Gray dashes are for places beside the map, which lie on the pale wall.

## Coexistence and precedence

- A tile in hand hides the network, the places for rods and the rods to move. Putting it down brings them back.
- A lifted rod shows only the places that keep the network whole without it. A press on it again puts it down. A rod moved a second time in a turn is not offered the place it came from: `Undo` takes a move back.
- A press on the map goes to what lies on top: keys, then places, then rods, then an industry tile that can work, then the tile itself.
- Every choice holds until the game moves on, and Undo takes choices back one by one before it takes back an Action.
- A press places. Only a party that can be turned, and a tile that ends the turn, wait for the confirm key.
- While producing, no good, movie, cigar or `Release` ever leaves its place in the chart or changes its size. Where `Release` cannot be pressed it says why. The week schedule is away until the turn ends, since the chart has the whole stock. The same chart stands there for the network step, and `Produce` moves nothing in it: only the tiles and rods beside it make way for the reviewer. The pirate ship's panel keeps its place until the turn ends, also once the ship has sailed.
- On a phone the chart has low rows, so that the map keeps the height: what the city supplies takes one line, and a cigar shows only what it costs.
- On a phone the reviewer stands where the prices stand otherwise, so that no row is added. Only the pirate ship adds a row, from `Produce` until the turn ends.
- Quick presses on a recipe, or on its tile, each make one, also while the last still rises from the map.
- While something is shown the places are away; the shade, the gold edges and the line round the network stay, so the map does not flicker.
- History shows no choices.

## Shared visual state

- `CannesGameSession` holds the choices as staged selections, in the order tile, site, lifted, cigar, releasing, kept, packing, thrown. The last tile, taken without a press, is stored as chosen automatically once it has a site, so `Undo` skips it. A choice belongs to one decision, the player and the number of Actions so far, and falls away with it.
- `BoardAnimator` holds the pieces shown on the map, which follow the game state once an Action has been shown.
- The tile looked at is no choice. It goes with the next Action or press on it.

## Render ownership

| Layer, from below                            | Owner                                                        |
| -------------------------------------------- | ------------------------------------------------------------ |
| Tiles, seams, shade, line of the network     | `map/MapBoard.svelte`                                        |
| Industry tiles that can work, tile looked at | `map/MapBoard.svelte`                                        |
| Cigars, rods, the ship                       | `map/{Cigar,Rod,Ship}Piece.svelte`, moved by `BoardAnimator` |
| Places, lifted rods, parties to sail to      | `map/MapTargets.svelte`                                      |
| Turn and confirm keys                        | `map/PlaceKeys.svelte`                                       |
| What rises from the map                      | `map/PuffMark.svelte`                                        |
| Buttons, counts and the note over the map    | `map/MapStage.svelte`                                        |

- The map is drawn at the scale it is seen in. The turn and confirm keys keep 48 px at every zoom.
- The buttons over the map give way while it is dragged or pinched, and on a phone while a tile is on trial. They stand upright beside a low map. Shown whole, the map is as large as it can be with the middle of every hex out from under them, and moves aside or down for that.
- On a phone the map leaves out the empty places once the tiles are laid. The map keeps at least a third of the height, and the recipes scroll before it gets less.

## Verification scenarios

- `Lay a party`: turning, confirming, a second tile in place of the first.
- `Lay another or place rods` and `Move rods`: the chart with the tiles left and the rods beside it, and lifting a rod.
- `Golf club`: a cigar in hand with the shade and the gold edges.
- `Release movies`: keeping one of two movies.
- `Too much for the week`: choosing what goes, and quick presses.
- `Send the pirate ship`: the shade with the parties lit.
- `Pirate ship`: the panel before and after a pre-release.
- `Last tile`: places under the corners of the map on a phone.

`tests/table.spec.ts` checks the layout of every scenario on a wide screen, a phone and a phone held sideways. `tests/turn.spec.ts` plays the choices with a mouse and with a finger.
