# Prairie Railroads UI interaction visual contract

The visual contract this UI keeps, in the sections [`docs/ui-interaction-visual-contract.md`](../../../docs/ui-interaction-visual-contract.md) requires. Seats in examples are Dana, Rhys, Ann and Tovah.

## Table layout

- **No rules in the UI.** The UI shows no rules text, rules dialog, rule tooltip or payoff formula: labels and short prompts only. No rules dialog, ? button, rule tooltip, "how to play" line or payoff formula appears anywhere, not even as a `title` or `aria-label`. Prompts and short labels only ("Play a card or draw.", "Bid $11", "Pass", "Build one segment · $5", "Western Build $15"). Ledger rows are labels with figures ("Income $35"), never how a figure is reached.
- **No art.** Every visual is drawn in code, in the style of the platform's Preussische Ostbahn: a navy table, parchment cards in an atlas's paper (a 1.5 px slate-green edge with a fine `--pr-rule` line 2.5 px inside it on the action area and the ledgers, the slate edge alone on the seat tickets and bid cards, italic small-capital subheads over a fine rule in the ledgers' header, italic small capitals for the tickets' figure labels, and italic second lines), and a drawn map of Kansas and its neighbours (washed land, water-lined rivers, the Flint Hills' hill strokes) in a slate-green atlas frame with a hairline neat line, with a faint grid. No board artwork, logo artwork or traced map: the ground is drawn from points set by the board's own places. The type is the two fonts Preussische Ostbahn ships, Libre Baskerville for text and map names and Alegreya Bold for headings, names and figures; the title carries its own copy of the same files, as every game package does. The cover is a plain drawing of lines and circles.
- **Regions.** `DefaultTableLayout`: a sidebar with history controls and the Players / History / Chat tabs, and a game column with the turn header, the action area, the map and the railroad ledgers, as the platform layout describes. The turn header's left end reads "Your turn", "[Name]'s turn", "History" or "End of game". Its right end holds Undo, the only reversal control. At the game end Undo stays while the action that ended the game may still be undone (a card played from hand; a draw or a growth roll stops Undo): the platform lets an Undo reopen a finished game, except a tournament's, which is final, and South African Railroads behaves the same.
- **Chat.** The Chat tab is the platform's `GameChat` on the parchment panel: messages, system messages and the composer in `--pr-ink`, times in `--pr-muted`, and a message under the pointer tinted `--pr-chat-hover`. Each of them meets AA (4.5:1) on the panel and on the tint.
- **Ledgers under the map.** At every width the railroad ledgers are one table under the map, so the map has the whole game column and the sidebar holds only the tickets.
- **Action area.** Exactly one of: the action panel for the acting player, the waiting view, the history description, or the game-end panel. A counter pill, "PD n of 8 · Deck n", sits at the panel's top right in every view, because both counts are public. The panel is a compact strip: its first line holds the prompt and its choices, and a muted second line the terms or the card in play.
- **Save in flight.** While the session is busy saving an action (the platform's `busy`), the action area keeps the view of the seat whose step it is (`myStep`), but `canAct` is false: every panel button, the bid stepper and Pass, the certificates and the ledger rows on offer are disabled, drawn in the panel's colours (a `--pr-line` border, `--pr-pill` fill and `--pr-grid` text, with the default cursor), and the map lights no segment, box or city and takes no press. A press stages nothing, and Undo is disabled, in `--pr-table-ink-off`. Everything returns when the save lands.
- **The card in play.** While a played or drawn card resolves, the panel's second line names it: "[Name] played CT" (or "drew"), with the short name (CT, OS, PD).
- **Hand.** On the acting player's card choice, the panel shows their personal cards as three buttons, CT, OS and PD, each with its count, plus a Draw button with the number of cards left. A kind with a count of 0 is not a button. Draw is not offered when the deck is empty.
- **Growth result.** After every Construct Track card the same line shows the two dice, small, tens die first, and "[City] grew". Each railroad that gains income follows as a badge with "+$n". When the chart owes a choice, the panel says which cities have already grown, and the choice follows (see intents).
- **Map.** A node-and-line map built from the board data, over a drawn ground (`GroundLayer`, one static group under everything else, with no filter, raster, mask or animation):
    - Kansas is washed from shortgrass in the west (`--pr-ground-west`) to tallgrass in the east (`--pr-ground-east`), edged in `--pr-ground-border`; its neighbours are parchment (`--pr-ground-neighbours`), parted by dash-dot state lines, with the strip south-west of Kansas that belonged to no state marked off at 100° W;
    - twelve water-lined rivers in `--pr-ground-river`, with lining strokes alongside in `--pr-ground-lining` (three on the Missouri, two on the main rivers, one on the rest). The Missouri is the land's north-east edge: it runs east of the start cities and west of their chips, so the chips stand in Missouri, and turns east at Kansas City between Leavenworth's chips and Kansas City's. Each river runs through points set beside the places it passes, on the side it really passes them, and keeps about 8 units clear of every place (`ground.spec.ts`). A place's name has a halo of the ground under it, so a river passing beneath a name is covered: a flat colour mixed from the wash's two ends at the name's middle, not the wash itself, since WebKit repaints a gradient under text slowly;
    - the Flint Hills are short hill strokes in `--pr-ground-hills` either side of a ridge from Manhattan south past Fredonia, never on a place, a name or a segment;
    - the geography is named, as labels only: NEBRASKA, COLORADO, MISSOURI, INDIAN TERRITORY and NO MAN'S LAND in spaced Libre Baskerville capitals in the margin (`--pr-ground-state-ink`); nine rivers along their lines inside the board and the Missouri in the margin, in Libre Baskerville Italic (`--pr-ground-river-ink`); and FLINT HILLS in spaced italic capitals (`--pr-ground-hills`). The names inside the board stand on a halo of the land's wash;
    - a town is a paper disc with an ink ring and its current income inside; a city adds Preussische Ostbahn's grey rim;
    - a grown town or city fills wheat, with a heavier ink ring and a thin outer ring, and shows its grown income;
    - a start city is an ink square with a cream inset and no figure, and the start cities stand in a column east of the grid;
    - a city whose income never changes (Topeka, Wichita) is a blue-grey hexagon with that income inside;
    - places that share a grid square stand apart within it;
    - a segment is a thin line with a small cube spot at its middle; built, it is drawn in the railroad's colour on a dark casing, with Preussische Ostbahn's cube (a rounded square) on the spot;
    - a one-way segment carries an arrow from its tail;
    - the Western Build boxes sit on the west edge, one per grid row under its row letter, each tied to its segment by a dotted leader, and a built box holds a cube in the railroad's colour;
    - a faint grid (ink at 12 %) divides the land, with its numbers along the top;
    - a band east of the land holds the start chips: a chip in each railroad's colour with its short name, in one column level with each start city its free first segment may leave. Once a railroad has started, only its chip where it started stays; its others go, and every chip keeps its place;
    - a one-line symbol key (start city, town, city, grown, one way, Western Build) sits along the bottom, with symbols and nouns only.

    The ground runs past the board into the frame's margin, 44 units at the sides and 28 above and below, so the neighbours show round Kansas at the fit view, zoomed and in full screen. The frame stands at the margin's outer edge: a 6-unit slate-green (`--pr-slate`) edge with rounded corners and a hairline neat line in `--pr-ground-border` inside it. The margin makes the whole drawing about 5 % wider and 6 % taller than the board, so at fit the board is drawn that much smaller; every place, box, chip, name and hit area keeps its size in map units.

    The map carries no controls other than its targets. Zoom and full-screen controls sit in a strip just above it. The map takes the game column's full width. It opens showing the whole board when that is half size or more, and otherwise at a cover fit that pans: always on the phone, and at 1280 px when the window is too short for the whole board above the ledgers.

- **Player tickets.** Preussische Ostbahn's passbook, a card per player:
    - a head band in the player's colour with their name, and "to act" while they act;
    - three figures: "Cash $n", "Next dividend +$n" (or "Final payoff next") and, softer, "If it ended now $n";
    - a stamp in the railroad's colour for each railroad held, with "×n" for more than one share;
    - the hand as three small counts (CT, OS, PD), dimmed at 0.

    The acting player's ticket has an outline in their colour. At the game end the figures read "Cash", "Final payoff +$n" and "Final score $n", and the hand goes.

- **Railroad ledgers.** One table, a row per railroad, under a header of column names:
    - the short name in the railroad's colour and its full name, with a "W [box]" chip once it has a Western Build;
    - Treasury; Shares left, as a row of five dots with the unsold ones filled and the count, or an ALL SOLD stamp;
    - Income, Value, Dividend and Final payoff, as figures only.

    Before its auction a railroad's row reads "At auction" while it is auctioned and "Up next" before. The railroad at auction or building is tinted in its colour with a bar at the left.

- **Auctions.** Every player sees the auction in the action area, as a two-line strip:
    - the share as a small certificate in the railroad's colour, with its short name and "one share";
    - a bid card per bidder in bidding order, topped in the bidder's colour, with their bid; the bidder to act wears the navy ring and a pass reads "passed";
    - on the second line, the terms, "Opened by [name] · Minimum bid $1" in the initial offering, or "Minimum bid $n" in an Offer Stock auction (with "Offered by [name]" when the share is the offerer's own);
    - and after them "Up next" with the railroads still to auction during the initial offering.

    The bidder gets a stepper (−, the amount, +, "Bid $n") and Pass, on the first line between the certificate and the bid cards: certificate, stepper, Bid, Pass, then the bids, packed from the left with nothing pushed to the right edge. With five seats the bid cards narrow (60 px, names cut short with an ellipsis) so the bidder's strip stays two lines at 1280 px (scenario 1 checks three, four and five seats). On a phone the bid cards keep their own row above the stepper and Pass.

- **Waiting view.** For a player who is not acting, the action area lists every action of the last step: the player's action and the system actions it set off, such as the drawn card, the dice and growth, or a sale. A line naming the player being waited on and their decision follows ("Ann is choosing a city to grow").
- **History.** The History tab groups entries by turn: the card (played or drawn), the dice and growth, the railroad choice and builder, and the build or sale with its price. Every line names the player who acted, the turn's own player as well as other bidders ("Rhys bid $11", "You passed"); only dividends and the final payoff, which are the table's, name no one. A jump enters History View at that turn. In History View the header reads "History", the action area describes the step that produced the shown state, and the map, tickets and ledgers show that state. Every line is built from the action's input and metadata, never from patches.
- **Game end.** The panel names the winner, or "[names] share the win" when players tie on the most money, then what ended the game as a short label, "Eighth Pay Dividends" or "Out of cards", and ranks every player by final cash, with equal cash sharing a place (tied winners are all 1st). Final payoffs appear only as figures in the ledgers and tickets. A game the players called or conceded, or one ended for stalling (the platform's calls, `gameSession.gameCall`), shows the platform's `CalledGameEnding` in place of all of this, and the history ends with the call in the platform's words (`CalledGameDescription`). No payoff was paid, so the tickets show cash, holdings and hand counts only, and the ledgers drop the dividend and final payoff rows: nothing is projected.

## Phone layout

Below the `sm` breakpoint the table keeps the platform's default layout: the history controls strip sits above the table, and the sidebar and the game column lie side by side, wider than the screen. The table opens scrolled to its end, on the game column. The platform makes the game column 90% of the screen wide (351 of 390 px), so the sidebar's last 31 px peek in at the left edge, beside an 8 px gap, as a cue that a sideways swipe reaches it. South African Railroads opens the same way, and the title does not override it.

- The game column, top to bottom: a compact turn header with Undo, the action panel, the map at a cover fit that pans, with double tap for full screen, and the ledger table, with short column names and without the full names and share dots.
- The sidebar holds the Players / History / Chat tabs, with the tickets full width.

Nothing inside the game column scrolls sideways at 390 px. In the panel, button rows wrap, and the four card buttons form a 2×2 grid. The certificates shrink (the building railroad's shows its treasury as a figure alone), the bid cards drop to their own row above the stepper, and the counter pill moves above the prompt. Every control the title draws is at least 34 px tall to tap: the panel's buttons and bid field, Undo, the ledgers' choices and the history's turn headings. The platform's own controls keep the platform's sizes, as they do in South African Railroads: the map's zoom and full-screen buttons (24 px), the sidebar tabs (32 px) and the history strip above the table (22 to 25 px). Map targets are drawn at the map's scale, which zoom and full screen enlarge, and each takes a press over an invisible area wider than it draws: everything within 24 map units of a lit segment's cube circle and of its line (stopping short of a city where other segments meet it, so neighbouring targets never overlap), within 24 map units of a growth city, and a 56 by 48 box around a Western Build box. Only the drawn target and its focus ring show. The city icons and names take no press, so they never cover a target (`mapTargets.spec.ts` checks the geometry on the map; scenarios 5 and 7 press beyond the drawn targets). Hover adds nothing, so every target is a tap target. The map is drawn as one surface at its displayed size (`renderAtViewScale`), never laid out and then scaled.

## Animation

No animation in the pre-alpha. Nothing moves, fades, pulses or transitions: no target, header change, cube placement, dice roll or growth. Targets are static. The map has no filtered shadows. The title adds no replay of its own: the platform's history strip has its "play history" control, which steps through the recorded actions, and each step shows the title's static view of that state.

## Palette

Every colour is a token declared in `src/app.css` under `:root`, which the build scopes to `[data-game-ui="prairie-railroads"]`. Components name tokens, never a raw colour. The colours are Preussische Ostbahn's.

| Token                                            | Meaning                                                                                 |
| ------------------------------------------------ | --------------------------------------------------------------------------------------- |
| `--pr-table`                                     | The navy table behind everything                                                        |
| `--pr-table-ink`                                 | Text and controls on the table: the turn header, tabs, history strip                    |
| `--pr-table-ink-off`                             | A disabled control on the table                                                         |
| `--pr-frame`                                     | A built segment's casing, railroad badge borders, Undo's hover                          |
| `--pr-slate`                                     | The map's frame, Western Build boxes, the hubs' edge, and the cards' edge               |
| `--pr-ink`                                       | Text and outlines on the cards and the map                                              |
| `--pr-ink-soft`                                  | Secondary text                                                                          |
| `--pr-muted`                                     | Labels, fine print                                                                      |
| `--pr-line`                                      | Pill borders, dividers                                                                  |
| `--pr-row-rule`                                  | The rules between ledger rows                                                           |
| `--pr-rule`                                      | The fine rule inside a card's edge and under the ledgers' header                        |
| `--pr-chat-hover`                                | A chat message under the pointer                                                        |
| `--pr-card`                                      | Parchment: the panel, tickets, ledgers                                                  |
| `--pr-pill`                                      | Counter and hand pills, the ledger header                                               |
| `--pr-chit`                                      | Bid cards and stepper buttons                                                           |
| `--pr-white`                                     | A lit segment's cube spot                                                               |
| `--pr-lit`                                       | Anything selectable: the navy ring, the lifted bidder, chips, buttons                   |
| `--pr-lit-fill`                                  | The pale fill inside the navy ring                                                      |
| `--pr-on-lit`                                    | Text on the lit navy                                                                    |
| `--pr-stamp`                                     | The ALL SOLD stamp                                                                      |
| `--pr-ground-west`, `--pr-ground-east`           | The land's wash, shortgrass in the west to tallgrass in the east                        |
| `--pr-ground-neighbours`                         | The neighbouring states and territories                                                 |
| `--pr-ground-river`, `--pr-ground-lining`        | The rivers and their lining strokes                                                     |
| `--pr-ground-hills`                              | The Flint Hills' hill strokes                                                           |
| `--pr-ground-border`                             | The land's edge and the state lines                                                     |
| `--pr-ground-state-ink`, `--pr-ground-river-ink` | The neighbours' names and the rivers' names                                             |
| `--pr-land`                                      | A start city's cream inset                                                              |
| `--pr-key`                                       | The symbol key's pill, edged in `--pr-ground-border`                                    |
| `--pr-grid`                                      | Grid numbers and row letters                                                            |
| `--pr-track`                                     | An unbuilt segment and its cube spot's edge                                             |
| `--pr-spot`                                      | A cube spot and a place's paper centre                                                  |
| `--pr-city-rim`                                  | A city's grey rim                                                                       |
| `--pr-hub`                                       | A hub's hexagon                                                                         |
| `--pr-start`                                     | A start city                                                                            |
| `--pr-grown`                                     | A grown place's wheat fill                                                              |
| `--pr-grown-ring`                                | A grown place's outer ring                                                              |
| `--pr-card-ct`                                   | Construct Track cards                                                                   |
| `--pr-card-os`                                   | Offer Stock cards                                                                       |
| `--pr-card-pd`                                   | Pay Dividends cards                                                                     |
| `--pr-on-railroad`                               | Text on a railroad's colour                                                             |
| `--pr-railroad-<short>`                          | Each railroad's colour: CRIP black, ATSF blue, KP purple, MKT green, SLSF red, MP brown |

Seat colours come from the session's colour helpers (`gameSession.colors`) and the title's seat palette, so a viewer's preferred colour carries through. The seats are Preussische Ostbahn's: pink, grey, white, teal and light blue. The title opts out of the site's colour-blind palette, whose brown and dark grey would sit too close to the railroads; its seat palette is kept apart from every other colour instead (`palette.spec.ts`): a seat from every railroad, a railroad from every other and from the lit navy and the grown wheat by a CIE76 difference of 27 or more, seats from one another by 30, and a seat from the table's and the map's neutrals by 20; the ground's colours, drawn only under the map where no seat colour is drawn, are not among those neutrals. Against each ground (the west and east wash and the neighbours) the grown wheat keeps a CIE76 difference of 33.5 or more, the lit navy ring a contrast of 6.2:1 or more, and every railroad's chip a difference of 40 or more. The white seat is a paper colour, as in Preussische Ostbahn, so it is not held apart from the paper-light neutrals it sits among.

## Visual intents

Each intent belongs to exactly one machine state and one player, the one who acts in it. Other viewers see the state in the waiting view without targets.

1. **Bid in an auction** (Bidding). The bidder to act gets the stepper and Pass, and their bid card wears the navy ring. The railroad being auctioned keeps its tinted row in the ledgers. Nothing on the map is interactive.
2. **Lay the free first segment** (FreeBuild). The listed open segments get the navy ring with its pale fill along them, a white cube spot and a navy "+$n" income chip, and become targets. A lone option is laid automatically, with no highlight.
3. **Choose a card** (ChoosingCard). The hand's CT, OS and PD buttons with a count above 0, plus Draw when the deck has cards, get a navy border. The map has no targets.
4. **Choose a growth city** (ChoosingGrowth). The cities the chart allows get a navy ring on the map and become targets. The panel offers the same cities as buttons, each listing the railroads that would gain ("MKT +$2 · SLSF +$1"). Tapping the ring or the button is the same choice.
5. **Choose the building railroad** (ConstructingTrack, before a railroad is chosen). The railroads the player may choose get a ledger row in the navy ring and a panel button with their treasury. A lone own railroad that can build is chosen automatically, and nothing is highlighted.
6. **Hand the build over** (ConstructingTrack, player controls no railroad that can build). Every railroad that can build is shown as in intent 5, even when only one can. After a railroad with tied controllers is chosen, the panel asks "Who builds for [railroad]?", with a button per controller.
7. **Build track** (ConstructingTrack or DelegatedBuild, railroad chosen). Every buildable single segment gets the navy ring, the white cube spot and its "+$n" chip. A Western Build box the railroad may take gets a navy border and a cost chip ("$15"). A drawn Construct Track lights single segments only, with no box. The panel leads with the railroad's certificate and its treasury, then "Build for [railroad]" over "Choose a lit segment or box" and the price chips that apply.
8. **Complete a double build** (same states, first segment chosen). The first segment's cube sits on it in the railroad's colour with a navy ring, on a dashed line. Only the segments that legally continue it stay lit. The Western Build box is unlit. The panel offers "Build one segment · $5". Tickets and ledgers show figures as if the first segment were built.
9. **Choose a share to offer** (OfferingStock, before the offer). The railroads with an offerable treasury share get a ledger row in the navy ring and a panel certificate with "min $n". The player's own shares follow under "Yours". From a drawn card, only the railroads with the most unsold shares are offered, and "Yours" is absent.

## Coexistence and precedence

Only one intent is live at a time, because each belongs to exactly one machine state. Within intents 7 and 8, the double-build stage wins: once a first segment is chosen, intent 7's other targets and the box are unlit until the stage is popped. During any auction the auctioned railroad's tinted row stays, whatever else the ledgers show. The growth result line (dice and grown city) is not an intent. It is panel text that stays above the railroad choice and the build prompt until the card's turn ends, and it never changes the map.

## Shared visual state

| State                                                              | Producer                                             | Consumers                                                                                             | Lifetime                                                   | Validity                                                                                                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build selection (railroad, then the first segment of a double)     | The session's staged selection, railroad stage first | Map (lit segments, pending cube, box), ledgers (selected border, figures as if built), tickets, panel | Cleared when a new state is published; Undo pops one stage | A stored railroad applies only while it is still an option and a build state is active. A lone railroad is an automatic stage that Undo never pops |
| Delegation selection (railroad, then builder when controllers tie) | The same staged selection                            | Ledgers, panel                                                                                        | As above                                                   | As above                                                                                                                                           |
| Shown state (the state as if the pending first segment were built) | Derived from the build selection                     | Every income, value, dividend, payoff and ticket figure                                               | While the first-segment stage exists                       | Follows the build selection                                                                                                                        |

History View shows none of these: `canAct` is false, so there are no targets and no staged selections, and the action area, map, tickets and ledgers show the displayed state. While a save is in flight `canAct` is also false: the staged selections stay as they are, but nothing can be staged, popped or pressed until the save lands.

## Render ownership

- The map is one SVG. City names are placed once from the map data, kept clear of city icons, cube circles, segment lines, Western Build boxes and leaders, and other names (`mapLabels.spec.ts`).
- Income chips sit beside their cube circle, on the side away from the line, and above the segments. The Western Build cost chip sits above and to the right of its box, clear of the next box's letter.
- Every name is drawn no wider than the room its placement keeps clear, so it never runs into what it was placed clear of.
- Each geography name inside the board slides along its line to the clear spot nearest the one it prefers: clear of every place, place name, Western Build box and letter, start chip, the key, the grid numbers, the other rivers and the names before it, and a ring's width (8 units) clear of every segment; where its line has no such spot (FLINT HILLS, across the band's segments, and the Verdigris), 3 units. The neighbours' names stand in the margin, clear of the same, inside the neat line. Each name's outline is estimated from Libre Baskerville's measured glyph widths with a margin, so it is never narrower than the name drawn (`mapLabels.spec.ts`; scenario 7 measures the names drawn).
- The start chips stand in the east band, off the land, so they are clear of every name and icon; groups of chips that would touch are pushed apart, and no chip moves when others go (`mapLabels.spec.ts`, `startChips.spec.ts`).
- The zoom and full-screen controls sit outside the map's drawing, so they never cover a label.
- In full screen the action area comes inside the wrapper's toolbar, so play goes on.

## Verification scenarios

Each scenario names its starting state, input and expected result, and is automated as a named fixture at desktop (1280 px) and phone (390 px, touch) unless marked manual. Place names below are examples; the fixtures use the map the title ships. The fixtures are the dev harness's scenarios in `src/scenarios` (its README maps each to its scenario number); the specs are `tests/contract.spec.ts`, with scenario 17 in `tests/phone.spec.ts`. The fixtures come from games of random legal moves, or of the scripted player, so a spec reads the seats, railroads and figures of its fixture rather than the example names below.

1. **Initial auction.** CRIP auction opened by Rhys, Rhys $8, Ann $10, Tovah passed, Dana to act with $70. Expected: CRIP certificate reading "one share", bid cards in order Rhys, Ann, Tovah, Dana, with Dana in the navy ring and Tovah's reading "passed"; "Opened by Rhys · Minimum bid $1"; "Up next" ATSF, KP, MKT, SLSF, MP; stepper at $11, capped at $70; no Undo. Other seats see the same panel without stepper or Pass. Every railroad's start chips stand at each of its start cities.
2. **Free first segment.** Ann won CRIP. Expected: the CRIP's free first segments lit, each with its "+$n". Choosing one builds it; the CRIP ledger shows that income. Undo after building reverses only the build.
3. **Choose a card.** Dana holds CT 5, OS 3, PD 1, with 12 cards in the deck. Expected: four buttons with those counts and "12 left", and "PD 2 of 8 · Deck 12". With PD 0, no PD button. With an empty deck, no Draw.
4. **Growth result.** Dana plays CT and rolls 3 then 4; the chart's primary city has not grown. Expected: dice 3 · 4, "[City] grew", a "+$n" badge per railroad that gains; the city filled wheat with its grown income, as every grown place is and no other; no Undo, because the roll is a barrier. Waiting players see the same dice and city in their waiting view.
5. **Growth fallback.** Ann draws CT and rolls 1 then 5; both cities in the row have grown. Expected: "[City] and [City] have grown", the allowed cities ringed on the map and offered as buttons with their gains. Tapping a ring equals pressing its button. No Undo.
6. **Railroad choice.** After scenario 4, with Dana controlling two railroads that can build. Expected: two dashed ledgers and two buttons. Choosing ATSF shows Undo, and Undo returns to the choice.
7. **Build targets.** ATSF chosen. Expected: every open segment touching ATSF's cities lit with its income chip. A one-way segment whose tail ATSF does not reach is not lit. A Western Build box ATSF may take is lit with "$15" while no Western Build is on the board, and with "$20" when one other is. Each railroad that has started shows only its start chip where it started; the others show all of theirs.
8. **Drawn Construct Track.** As scenario 7 from a drawn card. Expected: single segments only, with no box and no second-segment stage.
9. **Double in progress.** A first segment picked. Expected: pending cube with navy ring; only the segments that continue it lit; box unlit; "Build one segment · $5"; ATSF's income and dividend in the ledger, and Dana's next dividend, as if the first segment were built. Undo removes the first segment and restores scenario 7. Tapping the pending segment again also deselects it.
10. **Delegation.** Tovah's only controlled railroad has $3. Expected: dashed ledgers and buttons for each railroad that can build, none for those under $5. Choosing MKT, held 1–1 by Rhys and Ann, asks "Who builds for MKT?" with both names. Undo steps back once per stage. Choosing a builder hands the turn to that builder, who sees intent 7.
11. **Offer Stock, own card.** Rhys plays OS. Expected: a certificate for every railroad with a treasury share, each with its minimum; KP, MKT and SLSF under "Yours"; Undo takes back the card.
12. **Offer Stock, drawn card.** Expected: only the railroads tied for the most unsold shares, and no "Yours".
13. **Offer Stock auction.** ATSF share, value $40, Rhys opened at $10, Ann to act. Expected: "Minimum bid $8", Ann lifted, stepper at $11 capped at her cash. When the share is the offerer's own, bidding starts with the next seat and the terms add "Offered by Rhys".
14. **Waiting view.** Dana during Ann's fallback. Expected: "Ann drew [CT card, drawn]", the dice line, then "Ann is choosing a city to grow"; no targets anywhere for Dana.
15. **History.** Jump to Ann's turn from the History tab. Expected: header "History", the step described in the action area, and the map and ledgers as they stood then. Returning to live view restores the current state. Manual: step backward and forward through three turns.
16. **Game end.** The eighth PD is played. Expected: "End of game"; the winner's name, "Eighth Pay Dividends" and the cash ranking; tickets read "Final payoff" and "Final score"; ledgers show final payoff per share; no formula anywhere. With a tie on the most money, "[names] share the win" and each of them ranked 1st. A game ended by a player out of cards reads "Out of cards". When the ending card was played from hand, Undo shows and reopens the game; after a drawn card there is no Undo. A game the players called reads "The game was called." and the declared winner, with no cash ranking or end label; tickets and ledgers show no "Final payoff", "Final score", "Next dividend", "If it ended now" or dividend; and its history's last entry is "The game was called; [name] wins."
17. **Phone.** Every scenario above at 390 px. Expected: the platform's default layout (history strip above, the table scrolled to its end with the game column on screen and the sidebar's edge peeking in, the sidebar a swipe away), nothing in the game column scrolling sideways, the map panning at cover fit, and double tap opening full screen except on targets and buttons.
18. **No rules text.** A spec searches the rendered DOM, including `title` and `aria-label`, in every scenario for formula characters and phrases ("÷", "rounded up", "income ÷", "rules"). Expected: none found.
19. **No animation.** A spec asserts that no element in any scenario has a running CSS animation or transition.
20. **Save in flight.** With the next save held open: a bid from the initial auction, a single segment from a drawn Construct Track, the second segment of a double build, and an OS card from the card choice. Expected: while the save is held, the panel keeps the seat's view (no waiting view), every button and input in the action area and the ledgers is disabled, the map has no target, and Undo, where shown, is disabled; once the save lands, the next state's controls and targets work.
21. **Chat.** The Chat tab with the harness's messages, a system message among them, and text in the composer. Expected: message, system, time and composer text meet AA (4.5:1) on the panel and on the hover tint, and every message row takes the tint under the pointer.
