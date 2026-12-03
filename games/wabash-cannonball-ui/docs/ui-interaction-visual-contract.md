# Wabash Cannonball UI interaction visual contract

Seats in examples are Dana, Rhys, Ann and Tovah.

## Table layout

- **No rules in the UI.** The game is hosted under a permission that bars providing its rules. No rules dialog, ? button, rule tooltip, "how to play" line, formula or explanation of a figure appears anywhere, not even as a `title` or `aria-label`. Only prompts and short labels appear ("Pick an Action", "Build track · 3 left", "Choose a hex to develop", "Develop a hex", "Bid $9", "Pass", "End expansion"). Every figure is shown as a figure ("Income $23", "Dividend $12", "$3"), never with how it was reached.
- **No art.** Every visual is drawn in code: flat shapes, SVG, CSS rules and gradients, and two self-hosted fonts. There is no board picture, scan, raster image, icon artwork, logo or cover art beyond a cover drawn as plain SVG shapes.
- **Look.** A stock certificate:
    - the table bank-note green under a fine cross-hatch drawn in CSS;
    - the turn line ("Your turn", "Undo") in cream Playfair Display capitals, letterspaced;
    - the action box, player tickets, railroad cards and track panels cream, each in a certificate frame drawn outside it: from the outside in, a gold hairline, a thin green rule, then a double green rule (a rule and the panel's border). A player ticket keeps its seat-colour edge;
    - bands with square corners; buttons with 2 px corners and green edges;
    - round the map's frame, an engraved wave border 12 px deep: overlapping thin waves in pale gold on the table's green, one SVG per edge, with a gold hairline outside;
    - no CSS filter and no opacity on a group or anything board-sized: faint strokes carry their alpha in their own colour, `stroke-opacity` or `fill-opacity`.
- **Type.** Playfair Display (400 and 700) for headings, band titles, names and figures; Old Standard TT (400, 400 italic and 700) for text and buttons. Both are self-hosted WOFF2 files in `src/lib/fonts/`, each family's SIL Open Font License text beside it, loaded through the platform's `CustomFont` under the title's own family names (WC Playfair, WC Old Standard):
    - `PlayfairDisplay.woff2`, the whole variable font (weights 400 to 900), since its licence reserves the name Playfair Display;
    - `OldStandard-Regular-Latin.woff2`, `OldStandard-Italic-Latin.woff2` and `OldStandard-Bold-Latin.woff2`, the Latin range of each face; its licence reserves no name.
- **Regions.** The table uses `DefaultTableLayout`:
    - a sidebar with the history controls and the Players / History / Chat tabs;
    - a game column with the turn header, the action area and the board;
    - from 1600 px wide, and on a phone, the end column: the railroads' own pane (see Railroad cards).

    There is no tracks box. Wherever the sidebar sits beside the game column (640 px and wider), the action area takes the column's full width, in line with the map's frame inside its wave border, and the map's frame the rest of its height; the whole map is fitted inside the frame (where that would draw it smaller than 60%, it covers the frame and pans instead, as on a phone). The tracks sit in two small panels over the frame's left margin. From 640 px to 1599 px the railroad cards sit in a row under the frame; from 1600 px they stack in the end column, and the frame takes the room under it. The breakpoint is measured at 900 px tall: below about 1575 px the narrower game column wraps a four-seat auction's chips and the action rows to a second line, which takes the map's height back; from 1600 px both keep one line and a hex draws 56 px wide, against 48 px with the cards under the map. On a phone the tracks are one block under the map, and the cards sit in the pane a swipe to the end. The turn header's left end reads "Your turn", "[Name]'s turn", "History" or "End of game". Its right end holds Undo, the only reversal control.

- **Action area.** Exactly one of: the action panel for the acting player, the auction panel, the waiting view, the history description, or the game-end panel. The action panel and the auction panel are each one band plus at most one row: the band is dark for a plain prompt and in the railroad's colour while a railroad is in play (an auction, placing track); a turn with a single button keeps it in the band. On a desktop a row's controls run from the left, one gap apart, and nothing is pushed to the box's right edge: a row of choices ends with its plain choice (Offer no share, Build nothing), and an auction's row opens with the bid controls, Pass last among them, then the seat tokens. On a Decision turn the row holds the three Decisions, each a solid button with its track after it; on a phone they stack in three rows.
- **Map.** A flat-top hex map built from the board data, 19 columns with odd columns half a hex lower, on a hatched sea inside a frame:
    - each hex is a flat fill by kind, with no terrain symbol: farm cream with a darker edge, timber green, mine tan, city grey with a thin rim round a cream centre, industrial city tan with a diagonal hatch, Chicago blue-grey with the same rim;
    - every hex reads top to bottom: its coins, its value row, its railroad cubes;
    - coins: one gold coin per printed dollar on every hex, $1 farms included;
    - the value row: a cream cube with the value now, and the development mark, a hollow square with a dashed purple outline and a purple figure, with what development gives, joined by an arrow: [1] → [3] on cities, Fort Wayne and mines. A developed hex shows its development cube alone, filled purple with a white figure. A timber shows a blank development mark → $2, and a blank development cube once developed. Chicago shows [7], and an industrial city a white cube with its value now, read from its industrial city track. Farms show none;
    - names: start cities, industrial cities, Chicago and Fort Wayne print their names. Every other city prints its name in its empty cube slot (size 8 in the text face, squeezed to fit) until the first railroad cube arrives, and its name is always its hex's accessible name;
    - a name tag: a cream tag with a pointer, edged in the frame's green, above a city's hex, with the hex's edge lit gold, for any city: under a mouse or pen, on a city pick with keyboard focus, and after a long press on a phone (until the next touch). It flips below the hex at the top of the board view and keeps inside its sides, takes no pointer and is hidden from assistive technology. It is hidden while the map is zoomed to a step's picks, until a pan or zoom by hand. A long press never picks; a tap does;
    - a start city has a thin rim in its railroad's colour round a tint of that colour edged darker, with the railroad's short name over the city's name. It shows no cube; no other railroad ever enters it;
    - Fort Wayne carries a small Wabash tag in its right corner, at the end of its value row (moved a little left to make room), until the Wabash opens, clear of a pick's tag;
    - railroad cubes are squares in the railroad's colour, up to three in a row; four sit two and two, five three and two, a little smaller. A named hex with four or five moves its name and value row up;
    - a key on a cream card in the empty corner by Baltimore, nouns only: the kinds as swatches (Farm, Timber, Mine, City, Industrial city) and the marks (a coin, Cost; a cream cube, Income; the dashed development mark, Development).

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

- **Railroad cards.** One compact card per railroad, in the order PA, B&O, NYC, C&O, Wabash, in one row under the map that wraps to a second row when five do not fit at the cards' least width (never a sideways scroll). From 1600 px wide they stack in the end column under a "Railroads" heading set like the turn line; on a phone, in the same stack in the pane a swipe to the end. Each holds:
    - a band in the railroad's colour with its short name and "Treasury $n";
    - "Income $n" and "Dividend $n" on one line (per share now, or a dash with none sold);
    - "Shares n left" or "Shares All sold", and "Track" with a cube in the railroad's colour and the count;
    - in the railroads' pane only, "Held by" and a chip per holder, in the order each first bought: the seat's token (the initial on the seat's colour), the name and "×n". The row under the map has none, so the map keeps its height; the player tickets show who holds what.

    The Wabash card is greyed (muted text, no figures) and reads "Not open" until the Wabash opens.

- **Auctions.** Every player sees the auction in the action area:
    - a band in the railroad's colour: the railroad's short name; the kind ("Initial auction", "Capitalization" or "Wabash opens"), "one share" and "opened by [name]" when there is an opener; during the initial auctions "Up next" with the railroads still to come; and at the right "high $n [name]" once a bid is made. On a phone the band keeps the kind alone with the high bid;
    - a round token per bidder in bidding order from the opener: a circle in the seat's colour with the initial, then the name on one line (a long name clipped with an ellipsis, its text whole) and the bid: "?" for the bidder to act, "$n", or "passed". The bidder to act has a gold ring; a passed seat a grey outline and a grey circle.
    - the share certificate of the railroad on the block, at the box's left, 100 × 67 px, tilted 2° to the left, with a drawn shadow: a lathe-pattern border in the railroad's colour with four corner rosettes; the company's name in shaded capitals on an arc over "Rail Road Company" (PA, B&O, NYC) or "Railway Company" (C&O, Wabash); an oval vignette of a 4-4-0 locomotive over engraved hatching; "No. 1", "One Share", "Capital Stock", "Incorporated" and the company's founding year (PA 1846, B&O 1827, NYC 1853, C&O 1868, Wabash 1877); a red seal. It is decorative and hidden from assistive technology, since the band names the railroad; it shows in every auction and nowhere else.

    The bidder gets a stepper (−, the amount, +, "Bid $n") that starts at the smallest bid and stops at their cash, and Pass, before the tokens on one row; on a phone the band runs across the top, the certificate sits at the left of the tokens, two by two, and the controls run on one row under both. The auctioned railroad's card has a solid gold edge.

- **Events.** What an Expansion into Chicago or General Dividends set off is not shown above the action panel. The waiting view and the history list show one line per event: "[railroad] reached Chicago · Chicago Dividend $n a share: [name] +$n, …", and on the first entry "Wabash opens at Fort Wayne · income $n".
- **Waiting view.** For a player who is not acting, the action area lists every action of the last step: the player's action and the system actions it set off, such as builds with their costs, a development, an award, dividends or the Wabash opening. A line naming the player being waited on and their step follows ("Ann is choosing a Decision").
- **History.** The History tab groups entries by turn and by General Dividends:
    - a turn's entry has the Decision taken and what followed: the railroad and each track with its cost, then income and treasury; the hex developed and who gained; the share, the buyer and the price;
    - a General Dividends entry has each player's payout, then "Markers back to Start · Detroit to n".

    A jump enters History View at that step. In History View the header reads "History", the action area describes the step, and the map, tickets, railroad cards and tracks show the state it produced. A General Dividends description lists each railroad's dividend a share with what each holder got, then each player's total. Every line is built from the action's input and metadata, never from patches.

- **Game end.** The panel names the winner, or "[names] share the win" on a tie, and ranks every player by final cash, with "+$n last dividends" in small print.

## Palette

- **Table and panels.** Table `#1f3b2e` hatched `#274235`; panels and pills cream `#f4ecd6` and `#ebe2c6`; ink `#1d2a22`, soft ink `#2f3d33`, muted `#5d6b5f`; lines `#b9b08f`; the frame's green rule `#2f5d46`; gold `#c09a3e` and its fill `#f3e6bf`; the waves `#d9c27a`; the turn line's cream `#efe2b8`; the map's frame `#e9dfc2`. The chat sits on the panel cream: messages and the composer in ink, the time and redacted lines in muted, and a message under the pointer on a lighter tint `#f0e8d1`, on which muted text keeps AA. Gold, the tan markers, the stamp red `#8f2626` and the industrial hatch are set where they keep ΔE 30 from the brown seat.
- **Railroads.** In engraving inks: PA red `#9b2a24`, B&O blue `#233f73`, NYC green `#2d5a35`, C&O gold `#c9a227`, Wabash black `#1d1d1d`. Band text is white on four and dark on the C&O; every band, button and card text meets WCAG AA on its fill. Each share certificate is engraved in its railroad's own ink, a declared token: PA `#5a1818`, B&O `#21395b`, NYC `#284c2f`, C&O olive `#36341a` (its lathe pattern laced in the same ink), Wabash `#1d211f`. The PA's red and the C&O's olive are dark enough to keep ΔE 30 from the brown seat.
- **Development cube.** A deep purple cube with a white digit in a developed hex's value row (blank on a timber); what development gives is the same purple as a dashed outline round a cream square, with a purple digit. The purple is kept apart from every railroad and seat colour, so it reads as the development cube under any viewer's colours.
- **Map.** Farm and city centres cream `#f4ecd6`, farm edge `#b9ac88`, other hex edges `#efe5c8`; timber `#cfd6b4`; mine `#e2cfae`; city `#d6d0bd` with rim `#9c9478`; Chicago `#b9c9c0` with rim `#8e9797`; industrial city `#cdb995` hatched `#b39e7d`; start cities a tint of the railroad's colour edged darker; sea `#c7d3c4` hatched `#b3c2b0`, frame `#6f7f6a`; coins `#e2b33c`; cream value cubes edged `#3e4a3f`; timber's payment `#a68308`; the dim layer `#2a272240`. Chicago's rim, the industrial hatch, timber's payment and the C&O start city's edge are set where they keep ΔE 30 from the teal, brown and lime seats.
- **Seats.** The title's six seat colours: orange, pink, brown, grey drawn as teal, white drawn as lime, and purple drawn as a light lilac so it is never the development cube's purple. Grey and white are remapped because they would read as the board's greys and the white panels and city hexes. With a viewer's preferred colour switched on, a seat still takes one of these six. The site's colour-blind palette is not used, since its colours would fall on the railroads'.
- **Non-player marks.** Every colour the table draws that belongs to no player is at least ΔE 30 (CIE76) from every seat colour, and the seat colours are at least that far from each other, under any viewer's preferred colour. That is every declared token but the text inks (`--wc-ink`, `--wc-ink-soft`, `--wc-on-*`): the railroads, the development cube, gold, the tan markers, the board's fills, lines and figures, the panels and the greys. A spec builds the list from the declared tokens and holds this. No seat colour is drawn on the map.
- **Selectable.** Nothing is drawn with a dashed outline but the development mark. Choice buttons are solid: Decisions plain with a chevron, shares and railroads filled in the railroad's colour. A railroad card the player may pick, and the railroad being auctioned, have a solid gold edge; the building railroad's card a dark outline. On the map, while there are picks, every land hex that is not a pick lies under one flat translucent dim layer (`--wc-dim`), so the picks stand out in their own colours with their tags; the sea is never dimmed.
- **Tokens.** Every colour the table draws for no player is a `--wc-*` token declared once in `src/app.css`, scoped to the title's root. Components name tokens, never a raw colour. The seat colours are the exception: the platform's palette API needs them as literal values, so they are held in `src/lib/definitions/seatPalette.ts` and mirrored in `colorizer.ts` (written out whole so Tailwind finds them), and the palette spec keeps them apart from the tokens.

## Phone layout

The platform's columns: the game column is 90 vw, with the sidebar a sideways swipe away to the left and the railroads' pane a swipe away to the right, each peeking in 5 vw. Top to bottom, the game column holds:

1. the history controls strip;
2. a compact turn header with Undo;
3. the action area;
4. the map, in a box about 300 px tall inside its wave border, at a cover fit that pans, with zoom and full screen above it (see Picks and the zoom);
5. the tracks as one block of at most 80 px, three lines: "Cap", "Dev" and "Exp" rows with an "E" end box; Detroit and Wheeling; Pittsburgh and the purple cube with "n Development Cubes".

The sidebar holds the tabs. In the Players tab, the tickets run full width, and nothing else. The railroads' pane holds the five cards stacked under the "Railroads" heading, each with its Held by row. The History tab shows only the history list. There is no horizontal scroll at 390 px. The Decisions stack in three rows, the buttons one width, each track after its button; shares and railroads sit two by two with the plain choice full width under them; the auction's tokens sit two by two over one row of controls. Placing track keeps its band, with Treasury and Income on a second line. Every target is at least 34 px tall. Hover adds nothing.

The board is one SVG drawn at its displayed size (`renderAtViewScale`); every effect on it is piece-sized, and nothing on it uses a filter, mask or gradient, or an opacity on a group. The sea's hatch and the industrial cities' hatch are each one path of lines cut to their shape, never a pattern fill; the sea's rounded corners are its one clip path. The dim layer is one path, a closed hex per dimmed hex, whose fill colour carries its alpha.

## Picks and the zoom

- **Picks.** Building track and developing a hex offer picks on the map: each pick is its whole hex, a button with the hex's accessible name and its tag ("Cleveland $3", "Pittsburgh +$2"), taking a tap or Enter or Space anywhere inside the hex. A pick has no ring or outline of its own (keyboard focus draws an ink edge); its tag sits at the top of the hex, over the coins. Every other land hex lies under the dim layer.
- **The zoom.** On a step's first picks (building track, or developing once Development is chosen), the map fits their box plus one hex on every side:
    - wherever the sidebar sits beside the game column (the map at rest on the whole map): a hex at most 64 px wide on screen, never smaller than at rest, and no move at all unless hexes grow at least 1.1 times;
    - on a phone (the map at rest at a cover fit): hexes at least 37 px wide (or as at rest, if larger), at most 64 px; where the box does not fit at that size, the nearest group of picks that does, joined from the middle of the view, is centred at that size, and the rest are a pan away.

    After a placement the map fits the next picks again only if one has left the view. A manual pan or zoom stops the following until the next step. When the step ends (the Expansion ends, the hex is developed, or Undo takes the step back), the map returns to the view from before the first zoom. Nothing animates.

## Animation

One, after a press: choosing a Decision slides its cube one box right on its track in the action area, a CSS `transform` transition of 650 ms with a short gold trail, and the Decision is staged when it ends. With `prefers-reduced-motion: reduce` there is no slide. Nothing else moves, fades, pulses or transitions: no pick, zoom, header change, cube placement, marker or payout. Picks are static. The map uses no filters, masks or gradients; nothing on the table uses a CSS filter.

## Visual intents

Each intent belongs to exactly one machine state and one player, the one who acts in it. Other viewers see the state in the waiting view or the auction panel without picks.

1. **Bid in an auction** (share bidding, all three kinds). The bidder to act gets the stepper and Pass, and their token has the gold ring. Nothing on the map is interactive.
2. **Pick an Action** (choosing a Decision, nothing staged). A dark band "Pick an Action" over the three Decisions in one row (three stacked rows on a phone). Each is a plain solid button with the Decision's name and a chevron, then its track: a square per box before End, the End box "E", and the tan marker cube, drawn as on the map's track panel, on the box its marker stands on. The button's accessible name is the Decision and its place ("Capitalization, 1 of 3": the box counted from 1, of the boxes before End); the track is hidden from assistive technology. Hover or keyboard focus on a button lights its next box with a solid gold edge. A press slides that cube one box right, with a short gold trail, while the other two dim in alpha colours and every choice is disabled; the Decision is staged when the slide ends. A Decision at End is a greyed, disabled group with its cube in the End box, named "at End". The map has no picks.
3. **Choose a share to offer** (Capitalization staged). A dark band "Choose a share to offer" over a solid button for each railroad with an unsold share it may offer, in that railroad's colour with "min $n", and "Offer no share" at the right. The Wabash appears only once it is open. The matching railroad cards get a solid gold edge. Choosing a share sends the Decision with that share and opens the auction.
4. **Choose a hex to develop** (Development staged). A dark band "Choose a hex to develop" ("Develop a hex" on a phone) with "Develop nothing" in the band. Each hex that may be developed is a pick with a tag: "+$n" for the income each railroad there gains, or "$2" on a timber. Tapping a pick sends the Decision with that hex.
5. **Choose a railroad to build** (Expansion staged). A dark band "Choose a railroad to build" over a solid button for each railroad the player holds a share in, in its colour with "Treasury $n · n track", and "Build nothing" at the right. Their railroad cards get a solid gold edge. Choosing a railroad sends the Decision with that railroad, one press and one action, and the build picks follow.
6. **Build track** (expanding). One band in the railroad's colour: its short name, "Build track · n left", "Treasury $n · Income $n" and "End expansion". Every hex the railroad may enter next, and can pay for, is a pick with a tag giving that one track's cost ("$3"). The building railroad's card has a dark outline. Tapping a pick builds that track as its own action: the cube appears, the figures update, and the picks refresh. The Expansion ends by itself after the third track, or when nothing more can be built.

## Coexistence and precedence

Only one intent is live at a time, because each belongs to one machine state or one staged Decision. A staged Decision replaces intent 2 until Undo pops it. During an auction the auctioned railroad's solid gold edge stays, whatever else the cards show.

## Shared visual state

- **Decision stage.** Owned by the session as a staged selection holding the chosen Decision, set by a manual press once its cube's slide ends; with `prefers-reduced-motion: reduce`, at the press. A new game state presented during the slide ends it and stages nothing. Read by the panel, the map (development picks and the dim layer) and the railroad cards (gold edges). Lifetime: cleared when a new game state is presented. Validity: applies only on the acting player's own turn while choosing a Decision. Undo pops the stage first, and only then undoes the last action, so Undo after a railroad was chosen for an Expansion takes back that choice and returns to Pick an Action.
- **Pick step.** Owned by the session: building track while the player's railroad builds, developing while Development is staged. Read by the map's zoom, which follows the step's picks as Picks and the zoom says. It lasts through a save in flight, so a placement's save does not end the step.
- **History View.** No picks and no stages: `canAct` is false. The action area, map, tickets, railroad cards and tracks show the displayed state.
- **Save in flight.** While the session is busy with an action (the platform's `busy`), `canAct` is false: the panel and the staged Decision stay as they are, but the map shows no picks and no dim layer, every panel button, the stepper, Pass and Undo are disabled, and a press stages nothing. All of them return when the save lands.

## Render ownership

The ground (sea, hatch, frame) sits beneath the map layer (fills, rims, hatch, the dim layer, coins, names, value rows), which sits beneath the railroad cubes, which sit beneath the picks and their tags, which sit beneath the name tag and its gold edge. Only picks take clicks on the map, anywhere inside the hex; the name tag takes none. Names are kept inside their hex, compressed to fit when long. A pick's tag sits at the top of its hex, over the coins, clear of every name, value row and cube. The zoom controls never cover a hex at rest; the track panels sit over the frame's margin at rest and may cover hexes once the map is zoomed, taking no taps. The key sits in the empty corner by Baltimore.

## Verification scenarios

Each scenario names its starting state, input and expected result; the figures are examples, not fixtures. Where each runs: 10, 11, 14, 16 and 17 in Playwright on the harness scenarios (`tests/scenarios.spec.ts`), the panels of 1 to 6 in `tests/panels.spec.ts`, the Decision tracks of 2 (the row at 1280 and 1440 px, pointing, the slide, reduced motion, Undo and a Decision at End, on the harness's "Decision at end" scenario) in `tests/decisions.spec.ts` and their phone rows at 390 and 375 px in `tests/phone.spec.ts`, the picks and the zoom of 6 and 9 in `tests/picks.spec.ts`, 13 in `tests/history.spec.ts`, 15 in `tests/phone.spec.ts` (390 × 844, touch, and 375 px), the desktop layout at 1280 and 1440 px and the cards' edges in `tests/layout.spec.ts`, the look, the type, the frames, the contrast and the share certificate in `tests/theme.spec.ts` (the phone's certificate in `tests/phone.spec.ts`), the fonts and their licences in `src/lib/fonts/fonts.spec.ts`, 5 to 9 in the smoke test (`tests/play.spec.ts`) and the session specs, and 1 to 4, 12 and the zoom's rule in the session and view specs under `src/lib`. The manual parts are marked.

1. **Opening auction.** PA auction opened by Dana: Dana $8, Rhys $10, Ann passed, Tovah to act with $30. Expected: the PA share certificate at the box's left; a PA band reading "Initial auction · one share · opened by Dana", "Up next" B&O, C&O, NYC, and "high $10 Rhys"; tokens Dana $8, Rhys $10, Ann passed (grey), Tovah ? (gold ring); stepper at $11, capped at $30; no Undo; PA card gold. Other seats see the panel without stepper or Pass.
2. **Pick an Action.** Capitalization at End, Development one short of End, Expansion at its third box of 5. Expected: Capitalization a greyed, disabled group, its cube in the End box, named "Capitalization, at End"; Development 4 boxes and E, the cube on the 4th, named "Development, 4 of 4"; Expansion 5 boxes and E, the cube on the 3rd, named "Expansion, 3 of 5"; one row at 1280 and 1440 px, three rows of one button width at 390 and 375 px; no picks. Pointing at Expansion lights its 4th box gold, and only that box. Pressing Expansion slides its cube to the 4th box within a second, no choice pressable meanwhile, then shows "Choose a railroad to build"; under reduced motion that prompt shows in the next frame. Undo brings the row back with each cube on its own box.
3. **Share to offer.** Capitalization chosen with B&O 3 of 4 sold at income 21. Expected: a blue B&O button with "min $6", buttons for the other railroads with unsold shares, none for the Wabash before it opens, and "Offer no share". Undo returns to scenario 2.
4. **Capitalization auction.** Tovah opened B&O at $8, Dana to act. Expected: a B&O band "Capitalization · one share · opened by Tovah · high $8 Tovah", Dana's token ringed gold, stepper at $9.
5. **Railroad to build.** Expansion chosen by Rhys, holding B&O and NYC. Expected: two buttons with treasuries and track, and two railroad cards with a gold edge. Choosing NYC shows the picks; Undo takes back that choice and returns to Pick an Action.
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
17. **No animation.** A spec asserts that no element in any scenario has a running CSS animation or transition at rest; the Decision slide runs only after a press.
