# Wabash Cannonball UI interaction visual contract

Seats in examples are Dana, Rhys, Ann and Tovah.

## Table layout

- **No rules in the UI.** The game is hosted under a permission that bars providing its rules. No rules dialog, ? button, rule tooltip, "how to play" line, formula or explanation of a figure appears anywhere, not even as a `title` or `aria-label`. Only prompts and short labels appear ("Pick an Action", "Build · 3 left", "Choose a hex to develop", "Bid $9", "Pass", "End expansion"). Every figure is shown as a figure ("Income $23", "$14 / 6"), never with how it was reached.
- **No art.** Every visual is drawn in code: flat shapes, SVG, CSS and two self-hosted fonts. There is no board picture, scan, icon artwork, logo or cover art beyond a cover drawn as plain SVG shapes. The table's cross-hatch is a pre-rendered tile (`scripts/generate-textures.mjs`).
- **Look.** Flat and quiet on bank-note green:
    - the table `--wc-table` under a fine cross-hatch tile;
    - the turn line ("Your turn", Undo) in cream type on the green, sentence case; Undo an outlined button;
    - panels, cards and tiles flat cream with 6 px rounded corners (`--wc-radius`) and no frame, rule or shadow round them;
    - the map's frame a plain clipped area with the same corners, 8 px in from the game column's sides (6 px on a phone);
    - no CSS filter, mask or gradient, and no opacity on a group or anything board-sized.
- **Type.** Inter for every word of the interface (`--wc-font-ui`), and Roboto Condensed bold for the map's figures and names (`--wc-font-figures`). Both are self-hosted WOFF2 files in `src/lib/fonts/`, each with its SIL Open Font License text beside it, loaded through the platform's `CustomFont` under the title's own family names (WC Inter, WC Roboto Condensed). Neither licence reserves its name, so both ship as Latin subsets: `Inter-Variable-Latin.woff2` (the variable font, every weight, cut to Basic Latin, Latin-1, general punctuation, currency signs, arrows and the minus sign) and `RobotoCondensed-Bold-Latin.woff2`. Labels are at least 13 px on a desktop; small capitals appear only inline in an auction's band, never as a label over content.
- **Regions.** The table uses `DefaultTableLayout`:
    - a sidebar with the history controls and the Players / History / Chat tabs;
    - a game column with the turn header, the tracks, the action area when it has something to ask, and the map;
    - from 1600 px wide, and on a phone, an end column: the railroads' own pane.

    Wherever the sidebar sits beside the game column (640 px and wider), the column holds, top to bottom: the turn header, the tracks strip, the action box, the map's frame and, below 1600 px, the railroad cards in a row. The map's frame takes the height left but is never taller than the map fitted to its width, so the cards sit right under the map and any room left falls under them. The turn header's left end reads "Your turn", "[Name]'s turn", "History" or "End of game", with a gold "Pick an Action" tag while the player is to choose a Decision; its right end holds Undo, the only reversal control.

- **Tracks.** Two panels of tiles, each tile a name and a value over a meter, the panels split by hairlines between their tiles:
    - **Actions:** Capitalization, Development and Expansion, each its name, how many of its times before End it has been taken ("0/4" at the start, "End" once there) and one segment per time, filled tan as it is taken; the last segment is End, a light red until it is reached and the stamp red after. A chosen Decision shows its next segment filled already (red if it is End) and counts it ("4/5"). A tile's accessible name is the Decision and its count ("Expansion, 3 of 5", or "Capitalization, at End").
    - **Development:** Detroit, Wheeling and Pittsburgh, each its name over its values in equal cells with the city's value filled tan (no separate number), and Cubes "13/20" over a purple bar of the cubes left. The panel is on the board frame's darker cream, so it never reads as an Action.

    On a desktop both panels share the strip above the action box: side by side once both fit their tiles' names whole (a container 1060 px wide), stacked below that; no tile is ever narrower than its name and value. On a phone the Actions sit at the top of the game column, the three in one row, each its name on a line of its own over its meter and place; the Development panel tops the railroads' pane under a "Development" heading, two tiles to a row.

- **Action area.** Shows only when there is something to ask or show, and then exactly one of: the history description, the game-end panel, a payout, a staged Decision's prompt, the build band, the auction panel, or the waiting view. While the player is choosing a Decision with none staged, it is not shown: the Decisions are chosen on their tiles. A prompt is a plain heading line ("Choose a share to offer", "Choose a hex to develop", "Choose a railroad to build") with at most one row of choices; it never repeats the Decision's name. On a phone the heading is shorter ("Develop a hex", "Build a railroad"), the choice of nothing sits in the heading line ("No share", "Build nothing", "Develop nothing") and the choices are one row of small two-line chips.
- **Map.** A flat-top hex map built from the board data, 19 columns with odd columns half a hex lower, on the country round it, inside a frame:
    - the ground: the land in terrain colours (tallgrass, prairie edge, deciduous, mixed, conifer, pine and coastal; Canada in parchment), the mountains hachured in short ticks, the rivers and the straits between the lakes, the lakes and the Atlantic in a flat sea with Long Island, three water lines off every shore and a dark coast line. It is drawn as far as the frame can show (`groundReach`), takes no pointer and is never dimmed;
    - ten place names on the ground, all horizontal, in the interface face: Lake Erie and Atlantic, the Ohio and Wabash Rivers in italics; Canada, New England, Illinois, Indiana, Kentucky and Virginia in spaced capitals;
    - the playing area ruled round its outer hexes: a dark outline drawn under every hex, so its outer half shows the same round every hex;
    - each hex a flat fill by kind, with no terrain symbol: farm cream with a darker edge, timber green, mine tan; a plain city cream with a simple dark outline drawn over its neighbours' edges; an industrial city solid slate with its name and pips in white; Chicago deep navy in a gold frame, its name and pips in white; a start city a rim in its railroad's colour round a tint of it, its railroad's short name on a plate in its own colour over the city's name; Fort Wayne, the Wabash's home, dressed as a start city in the Wabash's black rim round a pale centre;
    - every hex reads top to bottom: its pips, its value row, its railroad cubes;
    - pips: one small dark pip per printed dollar of cost, in a tight row (light on the slate and navy hexes);
    - the value row: a cream cube with the value now and the development mark, a hollow square with a dashed purple outline and a purple figure, with what development gives, joined by an arrow: [1] → [3] on cities and mines. A developed hex shows its development cube alone, filled purple with a white figure. A timber shows a blank development mark → $2 in a deep olive gold, and a blank development cube once developed. Chicago shows [7], an industrial city a white cube with its value now. Farms show none. On a hex that prints no name the row sits close under the pips;
    - every figure and name on the map is in Roboto Condensed bold at 9 (a crowded named hex's name at 6.5), each kept inside its cube or hex;
    - names: start cities, industrial cities and Chicago print their names. Every other city, Fort Wayne too, prints its name below its value in its empty cube slot until the first railroad cube arrives (Fort Wayne's smaller, a unit clear of its rim), and its name is always its hex's accessible name. Nothing shows a name on hover, press or focus;
    - railroad cubes are squares in the railroad's colour, up to three in a row; four sit two and two, five three and two, a little smaller. One or two are 30% bigger than three; each count is as big as fits in every kind of hex, a unit clear of the edge, the pips, the value row, a name and the other cubes;
    - a key on a cream card with a soft edge in the empty corner by Baltimore, between the start cities' column and the board's edge: the land as swatches (Farm, Timber, Mine, City, Industrial, Chicago), then each mark drawn as the map draws it (three pips, Cost; [1] → [3], Income; a purple 3, Developed; the blank mark and $2, Timber pays), every name in one column in the interface face.

    The map carries no controls other than its picks. Zoom and full screen sit at its lower left, over the ground; no strip is kept clear for them.

- **Player tickets.** One flat card per player, its left edge 7 px in the seat's colour, drawn inside the card so it follows the rounded corners, holding:
    - the name and "Cash $n", a long name ending in "…" before the cash;
    - one line per railroad held, a swatch per share 2 px apart, and "+$n", what those shares pay at the next General Dividends;
    - "Next dividend +$n", or a dash with no shares (one rule over it).

    The player who must act has a 3 px outline in their colour and a cream ring round the card, so a dark seat still stands out on the table. At the game end the ticket reads "Final cash", each line shows what those shares paid at the last General Dividends, and the total reads "Last dividend +$n" ("+$0" with no shares). A game called before they were paid has no last dividend: its lines show their share counts, with no total.

- **Railroad cards.** One flat card per railroad, in the order PRR, B&O, NYC, C&O, Wabash, its band in the railroad's colour with its short name:
    - in the row under the map (640 to 1599 px), the band carries "$treasury / track" and a small locomotive in the band's text colour ("$14 / 6", one image named "Treasury $14, 6 track left"); under it Income, Dividend and Shares in three centred columns, each a quiet label over its value;
    - in the railroads' pane (from 1600 px, and on a phone), the band carries "Treasury $n"; under it Income, Dividend and Track (a swatch in the railroad's colour and the count) in three centred columns, then a line of 22 px circles, one per share: a seat circle (the initial on the seat's colour) for each share held, then a ring of dots per unsold share, then "All sold" when none is left. The line has one name for assistive technology ("Shares: Rhys 1, Tovah 2, 2 left").

    The Wabash card reads "Not open", centred, until the Wabash opens; in the pane it keeps a body of at least 72 px. A card the player may pick, the railroad on the block, or the building railroad has a frame in the railroad's own colour drawn over the card and a cream ring round it.

- **Auctions.** Every player sees the auction in the action area:
    - a band in the railroad's colour: its short name, then in small capitals the kind and who offered the share ("Initial auction · offered by Rhys", "Wabash opens · offered by Rhys"); a Capitalization's band names only who offered it, since the Actions show the Decision. During the initial auctions "Up next" with the railroads to come. The terms give way to "…" before anything wraps. On a desktop the band's lower-left corner is rounded where it meets the share; on a phone the band is one line, with the kind only when nothing is up next;
    - a chip per bidder in bidding order from the opener, in an even grid (each at least 150 px on a desktop, two to a row on a phone): the seat's dot, the name ending in "…" where it does not fit, and the bid. The seat to bid has a gold edge; a seat that passed is faded and struck through; the high bidder's chip is filled with the railroad's colour. A chip is named for assistive technology by the seat and its state ("Rhys, to bid, no bid", "Dana, passed", "Tovah, high bid $7"), the same text as its tooltip;
    - the share certificate of the railroad on the block at the box's left, 100 × 67 px (60 × 40 on a phone), tilted 2° to the left: a lathe-pattern border in the railroad's ink with four corner rosettes, the company's name in shaded capitals on an arc, an oval vignette of a 4-4-0 locomotive, "No. 1", "One Share", "Capital Stock", "Incorporated" and the founding year, a red seal. It is decorative and hidden from assistive technology.

    The bidder gets one joined field (−, the amount centred, +) that starts at the smallest bid and stops at their cash, then "Bid $n" and Pass: beside the chips on a desktop, centred under them on a phone.

- **Payouts.** When General Dividends or a Chicago Dividend are paid, every seat sees the payout in the action area until they press Continue (or, choosing an Action, press a Decision): the title ("General Dividends 3", or "Chicago Dividend" with "[railroad] reached Chicago"), what each railroad paid a share, then a row per player with what each railroad paid them and their total at the right, and "Markers back to Start · Detroit to n" while play goes on. Continue is the viewer's own and sends nothing. A payout shows once: until it is continued from or the viewer acts again; a table opened later shows the latest payout since the viewer last acted, and a payout undone and paid again shows again. The last General Dividends give way to the game-end panel.
- **Events.** What an Expansion into Chicago or General Dividends set off is also written in the history. The waiting view and the history list show one line per event: "[railroad] reached Chicago · Chicago Dividend $n a share", then each holder's payout, and "Wabash opens at Fort Wayne · income $n".
- **Waiting view.** For a player who is not acting, the action area shows the last step in short, centred and never scrolling: an Expansion as the history writes it (the railroad and its spaces, each space's cost in a narrow column; while it runs "[railroad] building" or "has built n spaces", and once over "expanded n spaces" with the total cost and the dividend before and after), with any auction it set off summed up as below; each run of bids and passes as one line, each bidder once with where they ended ("Bids Ann $6 · Rhys passed · Dana passed"); every other action as its line. Under a hairline, the player being waited on and their step ("Ann is choosing an Action").
- **History.** The History tab is a list of flat cards, oldest first, opening at the latest:
    - a turn's card has the seat's colour down its left edge and a heading, "● Name" and the Decision quietly at the right, over a hairline; its first line drops the seat's own name ("Offered a B&O share"); later lines keep every name;
    - an Expansion reads "[railroad] expanded n spaces", then each space built with its cost at the right, "Total cost" under a rule and "Dividend $3 → $4", the railroad's dividend a share just before and just after that Expansion ("$3, no change" when it stayed the same), then whatever else it set off. An earlier turn keeps the figures of its own time;
    - a General Dividends card has each railroad's dividend a share and each player's payout, then "Markers back to Start · Detroit to n".

    Seats are a coloured dot and the name in bold everywhere; railroads a small badge in their colour. There is no line for the player being waited on. A jump enters History View at that step: the header reads "History", the action area describes the step, and the map, tickets, cards and tracks show the state it produced. Every line is built from the action's input and metadata, never from patches.

- **History controls.** Cream on the green; a control that cannot be pressed is the same cream, faint (`--wc-on-table-quiet`), never grey.
- **Game end.** The panel names the winner, or "[names] share the win" on a tie, and ranks every player by final cash.

## Palette

Every colour the table draws for no player is a `--wc-*` token declared once in `src/app.css`, scoped to the title's root; components name tokens, never a raw colour, and a spec holds this.

- **Table and panels.** Table `#1f3b2e` hatched `#274235`; panels and pills cream `#f4ecd6` and `#ebe2c6`; a plain button's face `#fffaf0`; ink `#1d2a22`, soft ink `#2f3d33`, muted `#5d6b5f`; lines `#b9b08f`; edges `#d9cfb1`; gold `#c09a3e` and its fill `#f3e6bf`; the turn line's cream `#efe2b8`, faint `#efe2b880`; the map's frame `#e9dfc2`.
- **Tracks.** Empty segments `#e3d9bc`, filled ones tan `#c09a3e`, End `#ecc6c0` until reached and stamp red `#8f2626` after; on the Development panel's cream `#f7f0de` and `#f1e9d2`; on a chosen (dark) tile `#ffffff2e` with muted text `#c9c3ad`. A Decision at End keeps every segment filled, End in red, with only its name and count greyed. While choosing, a gold tray `#efdba2` of raised keys `#fffdf6` edged `#c4a457`, white under the pointer.
- **Railroads.** In train colours: PRR red `#c92722`, B&O blue `#1d3d9e`, NYC green `#1e8545`, C&O yellow `#f2d01a`, Wabash black `#1d1d1d`. Band text is white on four and dark on the C&O. Each share certificate is engraved in its railroad's own ink (PRR `#5a1818`, B&O `#21395b`, NYC `#284c2f`, C&O olive `#36341a`, Wabash `#1d211f`).
- **Development cube.** A deep purple `#7a1fa2` cube with a white digit; what development gives is the same purple as a dashed outline round a cream square, with a purple digit.
- **Map.** Farm and city cream `#f9eed1`, farm edge `#c2b07f`, other hex edges `#efe5c8`; timber `#d3dcae`; mine `#ebd1a5`; city outline and the map's outline `#4a5550`; industrial city slate `#6d7580`; Chicago navy `#22344f` framed `#c9a227`; Fort Wayne's centre `#e3e1da` edged `#1d1d1d`; pips `#4a5550` (`#e9ecef` on slate and navy); value cubes edged `#3e4a3f`; timber's payment `#4d5a12`; the key's edge `#959e90`; the dim layer `#2a272266`; a pick's ring white edged `#2b2a24`.
- **Ground.** Terrain: tallgrass `#dfdfa6`, prairie edge `#d5dba8`, deciduous `#cbd8aa`, mixed `#c4d2a9`, conifer `#bccba8`, pine `#d4dba9`, coastal `#d0daaa`, parchment `#e9dfc3`. Sea `#d3dfda`, water lines `#abc3c3`, coast `#4d5a52`, rivers `#909aa3`, hachure `#7c8556`. Names: water `#46636c`, land `#5f5f4d`.
- **Seats.** Orange, pink, brown, grey drawn as teal, white drawn as lime, and purple drawn as a light lilac, never the development cube's purple. With a viewer's preferred colour switched on, a seat still takes one of these six; the site's colour-blind palette is not used.
- **Non-player marks.** Every colour the table draws that belongs to no player is at least ΔE 30 (CIE76) from every seat colour, and the seats at least that far from each other, under any viewer's preferred colour: every declared token but the text inks (`--wc-ink`, `--wc-ink-soft`, `--wc-on-*`). A spec builds the list from the declared tokens and holds this.
- **Selectable.** Gold marks what may be chosen in the panels: the Decisions' tray and keys, the seat to bid. On the map a pick wears a white ring edged with a fine dark rule, and every land hex that is not a pick lies under one flat translucent dim layer; the ground is never dimmed. Only the development mark is dashed.

## Phone layout

The platform's columns, paged as in the 18xx tables: the game column is 90 vw, the sidebar a page to the left and the railroads' pane a page to the right, each 90 vw and peeking in 5 vw. One swipe turns one page and the columns snap; a swipe on the map pans the map first and turns the page once the map meets its edge. Top to bottom, the game column holds:

1. the history controls strip;
2. a compact turn header with Undo and, while choosing, the "Pick an Action" tag;
3. the Actions, the three in one row;
4. the action area, when it has something to ask;
5. the map, last, filling the column under them and never shorter than half the screen (`50dvh`; the column scrolls when the action box leaves less), at a cover fit: the map's height fills the frame and it pans sideways.

The sidebar holds the tabs. The railroads' pane is one column that scrolls when taller than the screen: the Development panel under its heading, then the five cards under "Railroads". There is no horizontal scroll within a page at 390 px. The build band is one line ("C&O · Build · 3 left · $10" and End expansion); a railroad's chip reads "$14 6" and the locomotive, with no slash. Every target is at least 34 px tall. Hover adds nothing.

The board is one SVG drawn at its displayed size (`renderAtViewScale`); every effect on it is piece-sized, and nothing on it uses a filter, mask or gradient, or an opacity on a group. The ground is static data in map units, drawn only as far as the frame can show, under one clip. The dim layer is one path whose fill carries its alpha.

## Picks and the zoom

- **Picks.** Building track and developing a hex offer picks on the map: each pick is its whole hex inside a white ring with a fine dark rule outside it, a button named by the hex and what it costs or gives ("Cleveland $3", "Pittsburgh +$2"), taking a tap, Enter or Space anywhere inside the hex. A pick carries no tag on the map; the hex's own pips and value row show through. Keyboard focus draws an ink edge. Every other land hex lies under the dim layer.
- **The zoom.** On a step's first picks (building track, or developing once Development is chosen), the map fits their box plus one hex on every side:
    - wherever the sidebar sits beside the game column (the map at rest on the whole map): a hex at most 64 px wide on screen, never smaller than at rest, and no move at all unless hexes grow at least 1.1 times;
    - on a phone (the map at rest at a cover fit): hexes at least 37 px wide (or as at rest, if larger), at most 64 px; where the box does not fit at that size, the nearest group of picks that does is centred, and the rest are a pan away.

    After a placement the map fits the next picks again only if one has left the view. A manual pan or zoom stops the following until the next step. When the step ends, the map returns to the view from before the first zoom. Nothing animates.

## Animation

Nothing moves, fades, pulses or transitions: no pick, zoom, header change, cube placement, marker or payout. Picks are static. The map uses no filters, masks or gradients; nothing on the table uses a CSS filter.

## Visual intents

Each intent belongs to exactly one machine state and one player, the one who acts in it. Other viewers see the state in the waiting view or the auction panel, with no picks.

1. **Bid in an auction** (share bidding, all three kinds). The bidder to act gets the joined field, Bid and Pass, and their chip has the gold edge. Nothing on the map is interactive.
2. **Pick an Action** (choosing a Decision, nothing staged). The turn line shows "Pick an Action"; the Actions panel turns into a gold tray of raised keys, one per Decision not at End. Pointing at a key deepens its edge and rings the segment a press would fill. A press stages the Decision at once. A Decision at End is a flat, greyed tile, not a key. No action box shows, and the map has no picks.
3. **Choose a share to offer** (Capitalization staged). The Capitalization tile is dark, its next box gold, and the other Decisions stay keys: a press on one switches the stage. "Choose a share to offer" over a button for each railroad with an unsold share it may offer, in its colour with "min $n", and "Offer no share" (in the heading on a phone). The matching railroad cards are framed. Choosing a share sends the Decision with that share and opens the auction.
4. **Choose a hex to develop** (Development staged). The Development tile dark; "Choose a hex to develop" with "Develop nothing". Each hex that may be developed is a pick. Tapping a pick sends the Decision with that hex.
5. **Choose a railroad to build** (Expansion staged). The Expansion tile dark; "Choose a railroad to build" over a button for each railroad the player holds a share in that could lay a track now (one with no track left, or no hex it can reach and pay for, is left out), in its colour with "$14 / 6" and the locomotive, and "Build nothing", always offered. Their cards are framed. Choosing a railroad sends the Decision with that railroad, one press and one action, and the build picks follow.
6. **Build track** (expanding). One band in the railroad's colour: its short name, "Build track · n left", "Treasury $n · Income $n" and "End expansion". The Expansion tile stays dark while the track is laid. Every hex the railroad may enter next and can pay for is a pick. The building railroad's card is framed. Tapping a pick builds that track as its own action. The Expansion ends by itself after the third track, or when nothing more can be built.

## Coexistence and precedence

Only one intent is live at a time, because each belongs to one machine state or one staged Decision. A Decision still running stays marked dark for everyone: Expansion while its track is laid, Capitalization through the auction it opened.

## Shared visual state

- **Decision stage.** Owned by the session as a staged selection holding the chosen Decision, set by a press on a Decision's key and replaced by a press on another. Read by the Actions (the dark tile), the action area (the prompt), the map (development picks and the dim layer) and the railroad cards (frames). Cleared when a new game state is presented. Undo pops the stage first, and only then undoes the last action. Undoing the player's own Decision Action (a share offered, a hex developed, a railroad chosen) stages that Decision again, so one Undo after choosing a railroad returns to "Choose a railroad to build", and the next to Pick an Action.
- **Running Decision.** Derived from the state: the staged Decision, or Expansion while an expansion runs, or Capitalization while its auction runs. Read by the Actions for everyone.
- **Pick step.** Owned by the session: building track while the player's railroad builds, developing while Development is staged. Read by the map's zoom. It lasts through a save in flight.
- **History View.** No picks and no stages: `canAct` is false.
- **Called or finished game.** No step is left, even in a hotseat game: no keys, no picks, and the game-end panel shows.
- **Save in flight.** While the session is busy with an action, `canAct` is false: the staged Decision's tile stays dark and the prompt stays, but the map shows no picks and no dim layer and every key and button is disabled. Undo stays: popping a stage is local and never waits on a save.

## Render ownership

The ground (terrain, hachure, rivers, water, Long Island, water-lining, coast line, then the place names) sits beneath the map layer: the map's outline, the hex fills, the city outlines and Chicago's frame, the dim layer, then the pips, names, plates and value rows. That sits beneath the railroad cubes, which sit beneath the picks and their rings, and the key sits over the ground in the corner by Baltimore. Only picks take clicks on the map, anywhere inside the hex. Names are kept inside their hex, compressed to fit when long. The zoom controls sit over the ground at the map's lower left.

## Verification scenarios

Each scenario names its starting state, input and expected result; the figures are examples, not fixtures. Where each runs: the scenarios in Playwright under `tests/` (`decisions.spec.ts` for 2 to 5, `panels.spec.ts` for the panels of 1 to 6, `picks.spec.ts` for 6 and 9, `history.spec.ts` for 13, `phone.spec.ts` for 15, `scenarios.spec.ts` for 10, 11, 14, 16 and 17, `layout.spec.ts` and `theme.spec.ts` for the layout and the look, `figures.spec.ts` and `citynames.spec.ts` for the map's figures and names), the fonts and their licences in `src/lib/fonts/fonts.spec.ts`, the palette in `src/lib/palette.spec.ts`, and the session and view specs under `src/lib`.

1. **Opening auction.** PRR auction offered by Dana: Dana $8, Rhys $10, Ann passed, Tovah to act with $30. Expected: the PRR certificate at the box's left; a band "PRR · INITIAL AUCTION · OFFERED BY DANA · UP NEXT" with the B&O, C&O and NYC badges; chips Dana $8, Rhys $10 (filled PRR red), Ann struck through, Tovah gold-edged; the field at $11, capped at $30. Other seats see the panel without controls.
2. **Pick an Action.** Capitalization at End, Development taken once of 4, Expansion three times of 5. Expected: the "Pick an Action" tag; Capitalization a flat greyed tile reading "End", its End segment red; Development and Expansion raised keys reading "1/4" and "3/5", named "Development, 1 of 4" and "Expansion, 3 of 5", each with 4 and 5 segments; no action box. Pointing at Expansion rings its 4th segment, and only that one; pressing it fills the 4th and reads "4/5". Pressing Expansion shows "Choose a railroad to build" in the next frame; pressing Development then switches to "Choose a hex to develop"; one Undo returns to Pick an Action.
3. **Share to offer.** Capitalization chosen with B&O 3 of 4 sold at income 21. Expected: a B&O button "min $6", buttons for the other railroads with unsold shares, none for the Wabash before it opens, and "Offer no share". Undo returns to scenario 2.
4. **Capitalization auction.** Tovah offered B&O at $8, Dana to act. Expected: a B&O band "OFFERED BY TOVAH" with no "Capitalization"; the Capitalization tile dark; Tovah's chip filled B&O blue, Dana's gold-edged; the field at $9.
5. **Railroad to build.** Expansion chosen by Rhys, holding B&O and NYC. Expected: two buttons with "$n / n" and the locomotive, and two framed cards. Choosing NYC shows the picks; Undo returns to "Choose a railroad to build" with Expansion still chosen, and NYC can be swapped for B&O.
6. **Build picks.** NYC with treasury $14, Cleveland holding PRR and B&O. Expected: Cleveland and the farm by New York picks, each ringed white, no tag; no pick on a timber or mine another railroad holds, on another start city, or on a hex costing more than the treasury; every other land hex dimmed, the ground not; the map zoomed to the picks; the NYC band "Build track · 3 left" with "End expansion"; the Expansion tile dark.
7. **Build a track.** Tap Cleveland. Expected: an NYC cube in Cleveland beside PRR and B&O; NYC treasury and income updated; "2 left"; the picks refresh. Undo removes the track.
8. **Expansion ends itself.** Build a third track. Expected: the turn moves on without a press, and the map returns to its view from before the zoom.
9. **Develop.** Development chosen. Expected: picks on every timber, mine and city with a railroad and no development cube, and on each industrial city with a railroad below its top value; Detroit with no railroad dimmed; "Develop nothing". Tapping Cleveland leaves its development cube alone in its value row and moves the Development marker.
10. **Chicago and the Wabash.** NYC's Expansion enters Chicago and ends. Expected: the history card with the Chicago Dividend per holder after the Expansion's total cost and dividend; a Wabash cube in Fort Wayne; the Wabash card live; the band "WABASH OPENS · OFFERED BY RHYS".
11. **General Dividends.** Two markers reach End. Expected: the payout panel for every seat, each railroad's rate a share and each player's payout and total, "Markers back to Start · Detroit to n", and Continue; payouts added to cash; markers back at Start; Detroit one box right; the history card with each player's payout.
12. **Waiting view.** Dana during Rhys's Expansion. Expected: Rhys's builds with costs, then "Rhys is building NYC track"; no picks for Dana; the Expansion tile dark for Dana too.
13. **History.** Jump to a General Dividends from the History tab. Expected: the History View of scenario 11, and returning to live view restores the current state.
14. **Game end.** Three railroads sold out at General Dividends. Expected: "End of game"; "[Name] wins" with every player ranked by final cash; tickets read "Final cash", each line what its shares paid at the last General Dividends and "Last dividend" their total, the same as the panel's last dividends.
15. **Phone.** Every scenario above at 390 × 844. Expected: the game column as listed, the pages snapping one swipe at a time, no horizontal scroll within a page, the map at least half the screen at a cover fit, and the Development panel at the top of the railroads' pane.
16. **No rules text.** A spec searches the rendered DOM in every scenario, including `title` and `aria-label`, for formula characters and phrases ("÷", "×", "rounded", "rules", "how to"). Expected: none found.
17. **No animation.** A spec asserts that no element in any scenario has a running CSS animation or transition at rest.
