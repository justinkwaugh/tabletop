# Wabash Cannonball UI interaction visual contract

Seats in examples are Dana, Rhys, Ann and Tovah.

## Table layout

- **No rules in the UI.** The game is hosted under a permission that bars providing its rules. No rules dialog, ? button, rule tooltip, "how to play" line, formula or explanation of a figure appears anywhere, not even as a `title` or `aria-label`. Only prompts and short labels appear ("Choose a Decision", "Build track · 3 left", "Choose a hex to develop", "Develop a hex", "Bid $9", "Pass", "End expansion"). Every figure is shown as a figure ("Income $23", "Dividend $12", "$3"), never with how it was reached.
- **No art.** Every visual is drawn in code: flat shapes, the platform's default type, a flat palette. There is no board picture, icon artwork, logo or cover art beyond a cover drawn as plain SVG shapes.
- **Regions.** The table uses `DefaultTableLayout`:
    - a sidebar with the history controls and the Players / History / Chat tabs;
    - a game column with the turn header, the action area and the board.

    There is no railroads pane and no tracks box. Wherever the sidebar sits beside the game column (640 px and wider), the action area takes the column's full width and the map's frame the rest of its height; the whole map is fitted inside the frame (where that would draw it smaller than 60%, it covers the frame and pans instead, as on a phone). The tracks sit in two small panels over the frame's left margin, and the railroad cards in a row under it. On a phone the tracks are one block under the map, and the cards sit in the Players tab under the player tickets. The turn header's left end reads "Your turn", "[Name]'s turn", "History" or "End of game". Its right end holds Undo, the only reversal control.

- **Action area.** Exactly one of: the action panel for the acting player, the auction panel, the waiting view, the history description, or the game-end panel. The action panel and the auction panel are each one band plus at most one row: the band is dark for a plain prompt and in the railroad's colour while a railroad is in play (an auction, placing track); a turn with a single button keeps it in the band.
- **Map.** A flat-top hex map built from the board data, 19 columns with odd columns half a hex lower, on a hatched sea inside a frame:
    - each hex is a flat fill by kind, with no terrain symbol: farm cream with a darker edge, timber green, mine tan, city grey with a thin rim round a cream centre, industrial city tan with a diagonal hatch, Chicago blue-grey with the same rim;
    - every hex reads top to bottom: its coins, its value row, its railroad cubes;
    - coins: one gold coin per printed dollar on every hex, $1 farms included;
    - the value row: a white cube with the value now, and the development mark, a hollow square with a dashed purple outline and a purple figure, with what development gives, joined by an arrow: [1] → [3] on cities, Fort Wayne and mines. A developed hex shows its development cube alone, filled purple with a white figure. A timber shows a blank development mark → $2, and a blank development cube once developed. Chicago shows [7], and an industrial city a white cube with its value now, read from its industrial city track. Farms show none;
    - names: only start cities, industrial cities, Chicago and Fort Wayne print their names. Every other city's name is its hex's accessible name and appears in the history;
    - a start city has a thin rim in its railroad's colour round a tint of that colour edged darker, with the railroad's short name over the city's name. It shows no cube; no other railroad ever enters it;
    - Fort Wayne carries a small Wabash tag in its right corner, at the end of its value row (moved a little left to make room), until the Wabash opens, clear of a pick's tag;
    - railroad cubes are squares in the railroad's colour, up to three in a row; four sit two and two, five three and two, a little smaller. A named hex with four or five moves its name and value row up;
    - a key on a cream card in the empty corner by Baltimore, nouns only: the kinds as swatches (Farm, Timber, Mine, City, Industrial city) and the marks (a coin, Cost; a white cube, Income; the dashed development mark, Development).

    The map carries no controls other than its picks. Zoom and full screen sit at its top left, in a strip clear of the drawing.

- **Tracks.** Short labels, each row or box carrying its full name as its accessible name ("Cap" is Capitalization, "E" is End):
    - the decision track: three rows (Cap, Dev, Exp) of small boxes ending in an E box, with a tan marker;
    - the industrial city tracks: Detroit 1–8, Wheeling 3–6 and Pittsburgh 4, 6, 8, with the box at each one's value filled tan;
    - the development cubes as one purple cube and "n Development Cubes".

    Where the sidebar sits beside the game column, the decision track and the development cubes are a small panel at the map frame's top left, under the zoom strip, and the industrial city tracks a second panel at its bottom left. Both are HTML over the frame, like the zoom strip, never part of the map, and take no taps or gestures, so the map under them still does. On a phone they are one block under the map (see Phone layout). There is no railroad income track (the railroad cards show each income) and no General Dividends count.

- **Player tickets.** One card per player, with a stripe in the player's colour, holding:
    - the name and "Cash $n";
    - one line per railroad held, with a certificate per share and "+$n", what those shares pay at the next General Dividends;
    - "Next dividend +$n", or a dash with no shares.

    The player who must act has a border in their colour. At the game end the ticket reads "Final cash" and each line shows its share count.

- **Railroad cards.** One compact card per railroad, in the order PA, B&O, NYC, C&O, Wabash, in one row under the map that wraps to a second row when five do not fit at the cards' least width (never a sideways scroll); on a phone, in two columns in the Players tab. The cards show no owners: the player tickets show who holds what. Each holds:
    - a band in the railroad's colour with its short name and "Treasury $n";
    - "Income $n" and "Dividend $n" on one line (per share now, or a dash with none sold);
    - "Shares n left" or "Shares All sold", and "Track" with a cube in the railroad's colour and the count.

    The Wabash card is greyed (muted text, no figures) and reads "Not open" until the Wabash opens.

- **Auctions.** Every player sees the auction in the action area:
    - a band in the railroad's colour: the railroad's short name; the kind ("Initial auction", "Capitalization" or "Wabash opens"), "one share" and "opened by [name]" when there is an opener; during the initial auctions "Up next" with the railroads still to come; and at the right "high $n [name]" once a bid is made. On a phone the band keeps the kind alone with the high bid;
    - a round token per bidder in bidding order from the opener: a circle in the seat's colour with the initial, then the name on one line (a long name clipped with an ellipsis, its text whole) and the bid: "?" for the bidder to act, "$n", or "passed". The bidder to act has a gold ring; a passed seat a grey outline and a grey circle.

    The bidder gets a stepper (−, the amount, +, "Bid $n") that starts at the smallest bid and stops at their cash, and Pass, at the right of the tokens on one row; on a phone the tokens sit two by two over the controls on one row. The auctioned railroad's card has a solid gold edge.

- **Events.** What an Expansion into Chicago or General Dividends set off is not shown above the action panel. The waiting view and the history list show one line per event: "[railroad] reached Chicago · Chicago Dividend $n a share: [name] +$n, …", and on the first entry "Wabash opens at Fort Wayne · income $n".
- **Waiting view.** For a player who is not acting, the action area lists every action of the last step: the player's action and the system actions it set off, such as builds with their costs, a development, an award, dividends or the Wabash opening. A line naming the player being waited on and their step follows ("Ann is choosing a Decision").
- **History.** The History tab groups entries by turn and by General Dividends:
    - a turn's entry has the Decision taken and what followed: the railroad and each track with its cost, then income and treasury; the hex developed and who gained; the share, the buyer and the price;
    - a General Dividends entry has each player's payout, then "Markers back to Start · Detroit to n".

    A jump enters History View at that step. In History View the header reads "History", the action area describes the step, and the map, tickets, railroad cards and tracks show the state it produced. A General Dividends description lists each railroad's dividend a share with what each holder got, then each player's total. Every line is built from the action's input and metadata, never from patches.

- **Game end.** The panel names the winner, or "[names] share the win" on a tie, and ranks every player by final cash, with "+$n last dividends" in small print.

## Palette

- **Railroads.** PA red, B&O blue, NYC green, C&O lemon yellow, Wabash black.
- **Development cube.** A deep purple cube with a white digit in a developed hex's value row (blank on a timber); what development gives is the same purple as a dashed outline round a white square, with a purple digit. The purple is kept apart from every railroad and seat colour, so it reads as the development cube under any viewer's colours.
- **Map.** Farm and city centres cream `#f7f3e7`, farm edge `#b5ab95`, other hex edges `#f8f4ea`; timber `#d5dcbc`; mine `#e0c9b2`; city `#c4c6c6` with rim `#a3a7a7`; Chicago `#a9c0c4` with rim `#8e9797`; industrial city `#c9b9a0` hatched `#b19b84`; start cities a 42% tint of the railroad's colour edged with 70% of it; sea `#c4d3d6` hatched `#aec1c5`, frame `#9ca5a9`; coins `#e2b33c`; white value cubes edged `#5c574d`; timber's payment `#a68308`; the dim layer `#2a272240`. Chicago's rim, the frame, the industrial hatch, timber's payment and the C&O start city's edge are set where they keep ΔE 30 from the teal, brown and lime seats.
- **Seats.** The title's six seat colours: orange, pink, brown, grey drawn as teal, white drawn as lime, and purple drawn as a light lilac so it is never the development cube's purple. Grey and white are remapped because they would read as the board's greys and the white panels and city hexes. With a viewer's preferred colour switched on, a seat still takes one of these six. The site's colour-blind palette is not used, since its colours would fall on the railroads'.
- **Non-player marks.** Every colour the table draws that belongs to no player is at least ΔE 30 (CIE76) from every seat colour, and the seat colours are at least that far from each other, under any viewer's preferred colour. That is every declared token but the text inks (`--wc-ink`, `--wc-ink-soft`, `--wc-on-*`): the railroads, the development cube, gold, the tan markers, the board's fills, lines and figures, the panels and the greys. A spec builds the list from the declared tokens and holds this. No seat colour is drawn on the map.
- **Selectable.** Nothing is drawn with a dashed outline but the development mark. Choice buttons are solid: Decisions plain, shares and railroads filled in the railroad's colour. A railroad card the player may pick, and the railroad being auctioned, have a solid gold edge; the building railroad's card a dark outline. On the map, while there are picks, every land hex that is not a pick lies under one flat translucent dim layer (`--wc-dim`), so the picks stand out in their own colours with their tags; the sea is never dimmed.
- **Tokens.** Every colour the table draws for no player is a `--wc-*` token declared once in `src/app.css`, scoped to the title's root. Components name tokens, never a raw colour. The seat colours are the exception: the platform's palette API needs them as literal values, so they are held in `src/lib/definitions/seatPalette.ts` and mirrored in `colorizer.ts` (written out whole so Tailwind finds them), and the palette spec keeps them apart from the tokens.

## Phone layout

The platform default: the game column fills the screen, and the sidebar is a sideways swipe away. Top to bottom, the game column holds:

1. the history controls strip;
2. a compact turn header with Undo;
3. the action area;
4. the map, in a box about 300 px tall at a cover fit that pans, with zoom and full screen above it (see Picks and the zoom);
5. the tracks as one block of at most 80 px, three lines: "Cap", "Dev" and "Exp" rows with an "E" end box; Detroit and Wheeling; Pittsburgh and the purple cube with "n Development Cubes".

The sidebar holds the tabs. In the Players tab, the tickets run full width and the railroad cards follow in two columns. The History tab shows only the history list. There is no horizontal scroll at 390 px. The Decision buttons sit three side by side, each name over its place; shares and railroads sit two by two with the plain choice full width under them; the auction's tokens sit two by two over one row of controls. Placing track keeps its band, with Treasury and Income on a second line. Every target is at least 34 px tall. Hover adds nothing.

The board is one SVG drawn at its displayed size (`renderAtViewScale`); every effect on it is piece-sized, and nothing on it uses a filter, mask or gradient, or an opacity on a group. The sea's hatch and the industrial cities' hatch are each one path of lines cut to their shape, never a pattern fill; the sea's rounded corners are its one clip path. The dim layer is one path, a closed hex per dimmed hex, whose fill colour carries its alpha.

## Picks and the zoom

- **Picks.** Building track and developing a hex offer picks on the map: each pick is its whole hex, a button with the hex's accessible name and its tag ("Cleveland $3", "Pittsburgh +$2"), taking a tap or Enter or Space anywhere inside the hex. A pick has no ring or outline of its own (keyboard focus draws an ink edge); its tag sits at the top of the hex, over the coins. Every other land hex lies under the dim layer.
- **The zoom.** On a step's first picks (building track, or developing once Development is chosen), the map fits their box plus one hex on every side:
    - wherever the sidebar sits beside the game column (the map at rest on the whole map): a hex at most 64 px wide on screen, never smaller than at rest, and no move at all unless hexes grow at least 1.1 times;
    - on a phone (the map at rest at a cover fit): hexes at least 37 px wide (or as at rest, if larger), at most 64 px; where the box does not fit at that size, the nearest group of picks that does, joined from the middle of the view, is centred at that size, and the rest are a pan away.

    After a placement the map fits the next picks again only if one has left the view. A manual pan or zoom stops the following until the next step. When the step ends (the Expansion ends, the hex is developed, or Undo takes the step back), the map returns to the view from before the first zoom. Nothing animates.

## Animation

None in the pre-alpha. Nothing moves, fades, pulses or transitions: no pick, zoom, header change, cube placement, marker or payout. Picks are static. The map uses no filters, masks or gradients.

## Visual intents

Each intent belongs to exactly one machine state and one player, the one who acts in it. Other viewers see the state in the waiting view or the auction panel without picks.

1. **Bid in an auction** (share bidding, all three kinds). The bidder to act gets the stepper and Pass, and their token has the gold ring. Nothing on the map is interactive.
2. **Choose a Decision** (choosing a Decision, nothing staged). A dark band "Choose a Decision" over three plain solid buttons, each the Decision's name and its place on its track ("Capitalization 1 of 3": the box its marker stands on, counted from 1, of the boxes before End). A Decision at End is a greyed box reading "At End". The map has no picks.
3. **Choose a share to offer** (Capitalization staged). A dark band "Choose a share to offer" over a solid button for each railroad with an unsold share it may offer, in that railroad's colour with "min $n", and "Offer no share" at the right. The Wabash appears only once it is open. The matching railroad cards get a solid gold edge. Choosing a share sends the Decision with that share and opens the auction.
4. **Choose a hex to develop** (Development staged). A dark band "Choose a hex to develop" ("Develop a hex" on a phone) with "Develop nothing" in the band. Each hex that may be developed is a pick with a tag: "+$n" for the income each railroad there gains, or "$2" on a timber. Tapping a pick sends the Decision with that hex.
5. **Choose a railroad to build** (Expansion staged). A dark band "Choose a railroad to build" over a solid button for each railroad the player holds a share in, in its colour with "Treasury $n · n track", and "Build nothing" at the right. Their railroad cards get a solid gold edge. Choosing a railroad sends the Decision with that railroad, one press and one action, and the build picks follow.
6. **Build track** (expanding). One band in the railroad's colour: its short name, "Build track · n left", "Treasury $n · Income $n" and "End expansion". Every hex the railroad may enter next, and can pay for, is a pick with a tag giving that one track's cost ("$3"). The building railroad's card has a dark outline. Tapping a pick builds that track as its own action: the cube appears, the figures update, and the picks refresh. The Expansion ends by itself after the third track, or when nothing more can be built.

## Coexistence and precedence

Only one intent is live at a time, because each belongs to one machine state or one staged Decision. A staged Decision replaces intent 2 until Undo pops it. During an auction the auctioned railroad's solid gold edge stays, whatever else the cards show.

## Shared visual state

- **Decision stage.** Owned by the session as a staged selection holding the chosen Decision, set by a manual press. Read by the panel, the map (development picks and the dim layer) and the railroad cards (gold edges). Lifetime: cleared when a new game state is presented. Validity: applies only on the acting player's own turn while choosing a Decision. Undo pops the stage first, and only then undoes the last action, so Undo after a railroad was chosen for an Expansion takes back that choice and returns to Choose a Decision.
- **Pick step.** Owned by the session: building track while the player's railroad builds, developing while Development is staged. Read by the map's zoom, which follows the step's picks as Picks and the zoom says. It lasts through a save in flight, so a placement's save does not end the step.
- **History View.** No picks and no stages: `canAct` is false. The action area, map, tickets, railroad cards and tracks show the displayed state.
- **Save in flight.** While the session is busy with an action (the platform's `busy`), `canAct` is false: the panel and the staged Decision stay as they are, but the map shows no picks and no dim layer, every panel button, the stepper, Pass and Undo are disabled, and a press stages nothing. All of them return when the save lands.

## Render ownership

The ground (sea, hatch, frame) sits beneath the map layer (fills, rims, hatch, the dim layer, coins, names, value rows), which sits beneath the railroad cubes, which sit beneath the picks and their tags. Only picks take clicks on the map, anywhere inside the hex. Names are kept inside their hex, compressed to fit when long. A pick's tag sits at the top of its hex, over the coins, clear of every name, value row and cube. The zoom controls never cover a hex at rest; the track panels sit over the frame's margin at rest and may cover hexes once the map is zoomed, taking no taps. The key sits in the empty corner by Baltimore.

## Verification scenarios

Each scenario names its starting state, input and expected result; the figures are examples, not fixtures. Where each runs: 10, 11, 14, 16 and 17 in Playwright on the harness scenarios (`tests/scenarios.spec.ts`), the panels of 1 to 6 in `tests/panels.spec.ts`, the picks and the zoom of 6 and 9 in `tests/picks.spec.ts`, 13 in `tests/history.spec.ts`, 15 in `tests/phone.spec.ts` (390 × 844, touch, and 375 px), the desktop layout at 1280 and 1440 px and the cards' edges in `tests/layout.spec.ts`, 5 to 9 in the smoke test (`tests/play.spec.ts`) and the session specs, and 1 to 4, 12 and the zoom's rule in the session and view specs under `src/lib`. The manual parts are marked.

1. **Opening auction.** PA auction opened by Dana: Dana $8, Rhys $10, Ann passed, Tovah to act with $30. Expected: a PA band reading "Initial auction · one share · opened by Dana", "Up next" B&O, C&O, NYC, and "high $10 Rhys"; tokens Dana $8, Rhys $10, Ann passed (grey), Tovah ? (gold ring); stepper at $11, capped at $30; no Undo; PA card gold. Other seats see the panel without stepper or Pass.
2. **Choose a Decision.** Capitalization at End, Development one short of End, Expansion at its third box of 5. Expected: Capitalization greyed "At End", Development "4 of 4", Expansion "3 of 5"; no picks.
3. **Share to offer.** Capitalization chosen with B&O 3 of 4 sold at income 21. Expected: a blue B&O button with "min $6", buttons for the other railroads with unsold shares, none for the Wabash before it opens, and "Offer no share". Undo returns to scenario 2.
4. **Capitalization auction.** Tovah opened B&O at $8, Dana to act. Expected: a B&O band "Capitalization · one share · opened by Tovah · high $8 Tovah", Dana's token ringed gold, stepper at $9.
5. **Railroad to build.** Expansion chosen by Rhys, holding B&O and NYC. Expected: two buttons with treasuries and track, and two railroad cards with a gold edge. Choosing NYC shows the picks; Undo takes back that choice and returns to Choose a Decision.
6. **Build picks.** NYC with treasury $14, Cleveland holding PA and B&O. Expected: Cleveland a pick tagged "$3"; the farm next to New York "$1"; no pick on a timber or mine another railroad holds, on another start city, or on a hex costing more than the treasury; every other land hex dimmed, the sea not; the map zoomed to the picks (at most 64 px a hex on a desktop frame, at least 37 px on a phone); an NYC band "Build track · 3 left" with "End expansion".
7. **Build a track.** Tap Cleveland. Expected: an NYC cube in Cleveland beside PA and B&O; NYC treasury $11, income +$2; "2 left"; the picks refresh, the map moving only if a pick left the view. Undo removes the track.
8. **Expansion ends itself.** Build a third track. Expected: the panel moves on without a press, and the map returns to its view from before the zoom.
9. **Develop.** Development chosen. Expected: picks on every timber, mine and city with a railroad and no development cube, and on each industrial city with a railroad below its top value; Pittsburgh at 6 tagged "+$2"; Detroit with no railroad dimmed; "Develop nothing". Tapping Cleveland leaves its development cube alone in its value row, adds +$2 income to every railroad there, and moves the Development marker.
10. **Chicago and the Wabash.** NYC's Expansion enters Chicago and ends. Expected: no events above the panel, the event lines with the Chicago Dividend per holder in the history list; a Wabash cube in Fort Wayne; the Wabash card live at income $1; the Wabash auction band "Wabash opens · one share · opened by Rhys".
11. **General Dividends.** Two markers reach End. Expected: payouts added to cash; markers back at Start; Detroit one box right; the history entry with each player's payout. In History View: header "History", each railroad's dividend a share and each player's total.
12. **Waiting view.** Dana during Rhys's Expansion. Expected: Rhys's builds with costs, then "Rhys is building NYC track"; no picks for Dana.
13. **History.** Jump to a General Dividends from the History tab. Expected: as scenario 11's History View, and returning to live view restores the current state. Manual: step back and forward through three turns.
14. **Game end.** Three railroads sold out at General Dividends. Expected: "End of game"; "[Name] wins" with every player ranked by final cash; tickets read "Final cash". On a tie, "[names] share the win".
15. **Phone.** Every scenario above at 390 px. Expected: the game column as listed, the sidebar a swipe away, no horizontal scroll, the map panning at cover fit, and the tracks block at most 80 px under the map.
16. **No rules text.** A spec searches the rendered DOM in every scenario, including `title` and `aria-label`, for formula characters and phrases ("÷", "×", "rounded", "rules", "how to"). Expected: none found.
17. **No animation.** A spec asserts that no element in any scenario has a running CSS animation or transition.
