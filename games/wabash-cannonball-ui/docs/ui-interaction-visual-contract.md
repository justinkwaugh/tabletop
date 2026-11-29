# Wabash Cannonball UI interaction visual contract

Seats in examples are Dana, Rhys, Ann and Tovah.

## Table layout

- **No rules in the UI.** The game is hosted under a permission that bars providing its rules. No rules dialog, ? button, rule tooltip, "how to play" line, formula or explanation of a figure appears anywhere, not even as a `title` or `aria-label`. Only prompts and short labels appear ("Choose a Decision", "Build NYC track (3 left)", "Choose a hex to develop", "Bid $9", "Pass", "End expansion"). Every figure is shown as a figure ("Income $23", "Dividend $12", "$3"), never with how it was reached.
- **No art.** Every visual is drawn in code: flat shapes, the platform's default type, a flat palette. There is no board picture, icon artwork, logo or cover art beyond a cover drawn as plain SVG shapes.
- **Regions.** The table uses `DefaultTableLayout`:
    - a sidebar with the history controls and the Players / History / Chat tabs;
    - a game column with the turn header, the action area and the board.

    At 1280 px and wider, the railroad ledgers sit in a pane right of the map. Below that they sit in the Players tab under the player tickets. The turn header's left end reads "Your turn", "[Name]'s turn", "History" or "End of game". Its right end holds Undo, the only reversal control.

- **Action area.** Exactly one of: the action panel for the acting player, the auction panel, the waiting view, the history description, or the game-end panel.
- **Map.** A flat-top hex map built from the board data, 19 columns with odd columns half a hex lower:
    - each hex is a flat fill by kind with its cost: farm (F), timber (T), mine (M), city, industrial city, start city, Chicago;
    - a city prints cost | income | developed income, with the income it pays now in bold;
    - an industrial city prints cost | income now, read from its industrial city track;
    - a start city is tinted in its railroad's colour, with a border in that colour;
    - Fort Wayne carries a small Wabash tag until the Wabash opens;
    - railroad cubes are squares in the railroad's colour, up to five in a hex, sized to fit;
    - a development cube is a round dot (see Palette);
    - a key with nouns only (Farm, Timber, Mine, City, Industrial city, Development) sits in the empty corner by Baltimore.

    The map carries no controls other than its targets. Zoom and full screen sit at its top left, in a strip clear of the drawing.

- **Tracks strip.** Under the map:
    - the decision track: three rows (Capitalization, Development, Expansion), each a Start box, plain boxes and an End box, with a tan marker;
    - the industrial city track: Detroit 1–8, Wheeling 3–6 and Pittsburgh 4, 6, 8, with the box at each one's value filled tan;
    - the development cubes as 20 dots, the used ones hollow, and "n left";
    - "General Dividends n";
    - the railroad income track 1–50 and a 50+ box, with each open railroad's marker on its income; tied markers stack, and an income past 50 shows its number beside the 50+ box.
- **Player tickets.** One card per player, with a stripe in the player's colour, holding:
    - the name and "Cash $n";
    - one line per railroad held, with a certificate per share and "+$n", what those shares pay at the next General Dividends;
    - "Next dividend +$n", or a dash with no shares.

    The player who must act has a border in their colour. At the game end the ticket reads "Final cash" and each line shows its share count.

- **Railroad ledgers.** One card per railroad, in the order PA, B&O, NYC, C&O, Wabash, holding:
    - a band in the railroad's colour with its short name and "Treasury $n";
    - "Income $n" and "Dividend $n" (per share now, or a dash with none sold);
    - an owner chip per sold share (the owner's initial in their colour) and an empty dashed slot per unsold share, with "n left" or "All sold";
    - "Cubes left n".

    The Wabash ledger is greyed (muted text, no figures) and reads "Not open" until the Wabash opens.

- **Auctions.** Every player sees the auction in the action area:
    - a side label: "Initial auction", "Capitalization" or "Wabash opens";
    - the share as a certificate, with short name, full name and "One share";
    - a seat card per bidder in bidding order from the opener, with their bid. The bidder to act lifts with a gold border, and a pass is stamped PASSED;
    - a terms line, "Opened by [name] · Minimum bid $n", and during the initial auctions "Up next" with the railroads still to come.

    The bidder gets a stepper (−, the amount, +, "Bid $n") that starts at the smallest bid and stops at their cash, and Pass. The auctioned railroad's ledger has a solid gold border.

- **Events.** When an Expansion that entered Chicago ends, the next panel opens with one line per event: "[railroad] reached Chicago · Chicago Dividend $n a share: [name] +$n, …", and on the first entry "Wabash opens at Fort Wayne · income $n". The waiting view and the history list show the same lines.
- **Waiting view.** For a player who is not acting, the action area lists every action of the last step: the player's action and the system actions it set off, such as builds with their costs, a development, an award, dividends or the Wabash opening. A line naming the player being waited on and their step follows ("Ann is choosing a Decision").
- **History.** The History tab groups entries by turn and by General Dividends:
    - a turn's entry has the Decision taken and what followed: the railroad and each track with its cost, then income and treasury; the hex developed and who gained; the share, the buyer and the price;
    - a General Dividends entry has each player's payout, then "Markers back to Start · Detroit to n".

    A jump enters History View at that step. In History View the header reads "History", the action area describes the step, and the map, tickets, ledgers and tracks show the state it produced. A General Dividends description lists each railroad's dividend a share with what each holder got, then each player's total. Every line is built from the action's input and metadata, never from patches.

- **Game end.** The panel names the winner, or "[names] share the win" on a tie, and ranks every player by final cash, with "+$n last dividends" in small print.

## Palette

- **Railroads.** PA red, B&O blue, NYC green, C&O lemon yellow, Wabash black.
- **Development cube.** A round dot with a white rim, in a deep purple. No railroad cube or seat mark is round, and the purple is kept apart from every seat colour, so it reads as the development cube under any viewer's colours.
- **Seats.** The title's six seat colours: orange, pink, brown, grey drawn as teal, white drawn as lime, and purple drawn as a light lilac so it is never the development cube's purple. Grey and white are remapped because they would read as the board's greys and the white panels and city hexes. With a viewer's preferred colour switched on, a seat still takes one of these six. The site's colour-blind palette is not used, since its colours would fall on the railroads'.
- **Non-player marks.** Every colour the table draws that belongs to no player is at least ΔE 30 (CIE76) from every seat colour, and the seat colours are at least that far from each other, under any viewer's preferred colour. That is every declared token but the text inks (`--wc-ink`, `--wc-ink-soft`, `--wc-on-*`): the railroads, the development cube, gold, the tan markers, the board's fills, lines and figures, the panels and the greys. A spec builds the list from the declared tokens and holds this. No seat colour is drawn on the map.
- **Selectable.** Gold, with a dashed border and pale gold fill, marks anything selectable; a solid gold border marks the railroad being auctioned. The C&O's lemon yellow is a band and a cube, never a dashed border, so it is not read as selectable.
- **Tokens.** Every colour the table draws for no player is a `--wc-*` token declared once in `src/app.css`, scoped to the title's root. Components name tokens, never a raw colour. The seat colours are the exception: the platform's palette API needs them as literal values, so they are held in `src/lib/definitions/seatPalette.ts` and mirrored in `colorizer.ts` (written out whole so Tailwind finds them), and the palette spec keeps them apart from the tokens.

## Phone layout

The platform default: the game column fills the screen, and the sidebar is a sideways swipe away. Top to bottom, the game column holds:

1. the history controls strip;
2. a compact turn header with Undo;
3. the action area;
4. the map, in a box about 300 px tall at a cover fit that pans, with zoom and full screen above it; when rings appear the map pans the least it can to show them all, and not at all if they are already in view;
5. the tracks strip, stacked, with the income track in rows of 17.

The sidebar holds the tabs. In the Players tab, the tickets run full width and the ledgers follow in two columns. The History tab shows only the history list. There is no horizontal scroll at 390 px. Button rows wrap, the Decision buttons stack one per row, and the certificate shrinks above the seat cards. Every target is at least 34 px tall. Hover adds nothing.

The board is one SVG drawn at its displayed size (`renderAtViewScale`); every effect on it is piece-sized, and nothing on it uses a filter, mask or gradient.

## Animation

None in the pre-alpha. Nothing moves, fades, pulses or transitions: no target, header change, cube placement, marker or payout. Targets are static. The map uses no filters, masks or gradients.

## Visual intents

Each intent belongs to exactly one machine state and one player, the one who acts in it. Other viewers see the state in the waiting view or the auction panel without targets.

1. **Bid in an auction** (share bidding, all three kinds). The bidder to act gets the stepper and Pass, and their seat card lifts. Nothing on the map is interactive.
2. **Choose a Decision** (choosing a Decision, nothing staged). The panel shows three Decision buttons, each with its small track and where the marker would go ("→ 3 of 5", "→ End"). Each button with its marker short of End gets a dashed gold border. A Decision at End is a greyed panel reading "At End". The map has no targets.
3. **Choose a share to offer** (Capitalization staged). The panel shows a certificate for each railroad with an unsold share it may offer, each with "min $n", plus "Offer no share". The Wabash appears only once it is open. The matching ledgers get a dashed gold border. Choosing a certificate sends the Decision with that share and opens the auction.
4. **Choose a hex to develop** (Development staged). Each hex that may be developed gets a dashed gold ring and a tag: "+$n" for the income each railroad there gains, or "$2" on a timber. The panel reads "Choose a hex to develop" with "Develop nothing". Tapping a ring sends the Decision with that hex.
5. **Choose a railroad to build** (Expansion staged). The panel shows a button for each railroad the player holds a share in, with its treasury and cubes left, plus "Build nothing". Their ledgers get a dashed gold border. Choosing a railroad sends the Decision with that railroad, one press and one action, and the build rings follow.
6. **Build track** (expanding). Every hex the railroad may enter next, and can pay for, gets a dashed gold ring with a tag giving that one track's cost ("$3"). The panel reads "Build [railroad] track (n left)" with the railroad's treasury and income, and "End expansion". The building railroad's ledger has a dark outline. Tapping a ring builds that track as its own action: the cube appears, the figures update, and the rings refresh. The Expansion ends by itself after the third track, or when nothing more can be built.

## Coexistence and precedence

Only one intent is live at a time, because each belongs to one machine state or one staged Decision. A staged Decision replaces intent 2 until Undo pops it. Event lines (Chicago Dividend, Wabash opening) are panel text above the next intent and never change the map. During an auction the auctioned railroad's solid gold border stays, whatever else the ledgers show.

## Shared visual state

- **Decision stage.** Owned by the session as a staged selection holding the chosen Decision, set by a manual press. Read by the panel, the map (development rings) and the ledgers (dashed borders). Lifetime: cleared when a new game state is presented. Validity: applies only on the acting player's own turn while choosing a Decision. Undo pops the stage first, and only then undoes the last action, so Undo after a railroad was chosen for an Expansion takes back that choice and returns to Choose a Decision.
- **History View.** No targets and no stages: `canAct` is false. The action area, map, tickets, ledgers and tracks show the displayed state.

## Render ownership

The map layer (fills, costs, names, letters) sits beneath the railroad cubes and development dots, which sit beneath the rings and their tags. Only rings take clicks on the map. City names are kept inside their hex, compressed to fit when long. A ring's tag sits inside its hex: at the bottom on farm, timber and mine, at the top on a city. The zoom controls never cover a hex. The key sits in the empty corner by Baltimore.

## Verification scenarios

Each scenario names its starting state, input and expected result; the figures are examples, not fixtures. Where each runs: 10, 11, 14, 16 and 17 in Playwright on the harness scenarios (`tests/scenarios.spec.ts`), 13 in `tests/history.spec.ts`, 15 in `tests/phone.spec.ts` (390 × 844, touch, and 375 px), 5 to 9 in the smoke test (`tests/play.spec.ts`) and the session specs, and 1 to 4 and 12 in the session and view specs under `src/lib`. The manual parts are marked.

1. **Opening auction.** PA auction opened by Dana: Dana $8, Rhys $10, Ann passed, Tovah to act with $30. Expected: PA certificate; seats Dana, Rhys, Ann, Tovah with Tovah lifted and Ann stamped PASSED; "Opened by Dana · Minimum bid $7"; "Up next" B&O, C&O, NYC; stepper at $11, capped at $30; no Undo; PA ledger gold. Other seats see the panel without stepper or Pass.
2. **Choose a Decision.** Capitalization at End, Development one short of End, Expansion at 2 of 5. Expected: Capitalization greyed "At End", Development "→ End", Expansion "→ 3 of 5"; no rings.
3. **Share to offer.** Capitalization chosen with B&O 3 of 4 sold at income 21. Expected: a B&O certificate with "min $6", certificates for the other railroads with unsold shares, none for the Wabash before it opens, and "Offer no share". Undo returns to scenario 2.
4. **Capitalization auction.** Tovah opened B&O at $8, Dana to act. Expected: "Opened by Tovah · Minimum bid $6", Dana lifted, stepper at $9.
5. **Railroad to build.** Expansion chosen by Rhys, holding B&O and NYC. Expected: two buttons with treasuries and cubes left, and two dashed ledgers. Choosing NYC shows the rings; Undo takes back that choice and returns to Choose a Decision.
6. **Build rings.** NYC with treasury $14, Cleveland holding PA and B&O. Expected: Cleveland ringed "$3"; the farm next to New York "$1"; no ring on a timber or mine another railroad holds, on another start city, or on a hex costing more than the treasury; "Build NYC track (3 left)" and "End expansion".
7. **Build a track.** Tap Cleveland. Expected: an NYC cube in Cleveland beside PA and B&O; NYC treasury $11, income +$2; "(2 left)"; the rings refresh. Undo removes the track.
8. **Expansion ends itself.** Build a third track. Expected: the panel moves on without a press.
9. **Develop.** Development chosen. Expected: rings on every timber, mine and city with a railroad and no development cube, and on each industrial city with a railroad below its top value; Pittsburgh at 6 tagged "+$2"; Detroit with no railroad unringed; "Develop nothing". Tapping Cleveland adds a development cube and +$2 income to every railroad there, and moves the Development marker.
10. **Chicago and the Wabash.** NYC's Expansion enters Chicago and ends. Expected: the event lines with the Chicago Dividend per holder; a Wabash cube in Fort Wayne; the Wabash ledger live at income $1; the Wabash auction with "Opened by Rhys · Minimum bid $1".
11. **General Dividends.** Two markers reach End. Expected: payouts added to cash; markers back at Start; Detroit one box right; the history entry with each player's payout. In History View: header "History", each railroad's dividend a share and each player's total.
12. **Waiting view.** Dana during Rhys's Expansion. Expected: Rhys's builds with costs, then "Rhys is building NYC track"; no targets for Dana.
13. **History.** Jump to a General Dividends from the History tab. Expected: as scenario 11's History View, and returning to live view restores the current state. Manual: step back and forward through three turns.
14. **Game end.** Three railroads sold out at General Dividends. Expected: "End of game"; "[Name] wins" with every player ranked by final cash; tickets read "Final cash". On a tie, "[names] share the win".
15. **Phone.** Every scenario above at 390 px. Expected: the game column as listed, the sidebar a swipe away, no horizontal scroll, and the map panning at cover fit.
16. **No rules text.** A spec searches the rendered DOM in every scenario, including `title` and `aria-label`, for formula characters and phrases ("÷", "×", "rounded", "rules", "how to"). Expected: none found.
17. **No animation.** A spec asserts that no element in any scenario has a running CSS animation or transition.
