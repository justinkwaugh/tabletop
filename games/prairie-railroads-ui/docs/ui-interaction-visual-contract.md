# Prairie Railroads UI interaction visual contract

The visual contract this UI keeps, in the sections [`docs/ui-interaction-visual-contract.md`](../../../docs/ui-interaction-visual-contract.md) requires. Seats in examples are Dana, Rhys, Ann and Tovah.

## Table layout

- **No rules in the UI.** The UI shows no rules text, rules dialog, rule tooltip or payoff formula: labels and short prompts only. No rules dialog, ? button, rule tooltip, "how to play" line or payoff formula appears anywhere, not even as a `title` or `aria-label`. Prompts and short labels only ("Play a card or draw.", "Bid $11", "Pass", "Build one segment · $5", "Western Build $15"). Ledger rows are labels with figures ("Income $35"), never how a figure is reached.
- **No art.** Every visual is drawn in code: plain shapes, the platform's default type, a flat palette. No terrain, board artwork, logo artwork or custom fonts. The cover is a plain drawing of lines and circles.
- **Regions.** `DefaultTableLayout`: a sidebar with history controls and the Players / History / Chat tabs, and a game column with the turn header, the action area and the map, as the platform layout describes. The turn header's left end reads "Your turn", "[Name]'s turn", "History" or "End of game". Its right end holds Undo, the only reversal control. At the game end Undo stays while the action that ended the game may still be undone (a card played from hand; a draw or a growth roll stops Undo): the platform lets an Undo reopen a finished game, except a tournament's, which is final, and South African Railroads behaves the same.
- **Ledger pane.** At 1280 px and wider the railroad ledgers sit in a pane right of the map, so the sidebar holds only the tickets. Narrower, the ledgers follow the tickets in the Players tab.
- **Action area.** Exactly one of: the action panel for the acting player, the waiting view, the history description, or the game-end panel. A counter strip, "PD n of 8" and "Deck n", sits at the panel's top right in every view, because both counts are public.
- **The card in play.** While a played or drawn card resolves, it appears face up in the panel as a small card: its short name (CT, OS, PD), the full card name, and a "drawn" tag when it came from the Draw deck.
- **Hand.** On the acting player's card choice, the panel shows their personal cards as three buttons, CT, OS and PD, each with its count, plus a Draw button with the number of cards left. A kind with a count of 0 is not a button. Draw is not offered when the deck is empty.
- **Growth result.** After every Construct Track card the panel shows the two dice, tens die first, and "[City] grew". Each railroad that gains income follows as a badge with "+$n". When the chart owes a choice, the panel says which cities have already grown, and the choice follows (see intents).
- **Map.** A plain node-and-line map built from the board data:
    - a city is a circle with its current income inside, and a grown city gets a grey ring;
    - a start city is a dark square with no figure, and the start cities stand in a column east of the grid;
    - a city whose income never changes (Topeka, Wichita) is a hexagon with that income inside;
    - places that share a grid square stand apart within it;
    - a segment is a line with a cube circle at its middle, which fills with the railroad's colour when built;
    - a one-way segment carries an arrow from its tail;
    - the Western Build boxes sit on the west edge, one per grid row, each tied to its segment by a dotted leader, and a built box holds a cube in the railroad's colour;
    - grid numbers run along the top and grid letters down the right;
    - a one-line symbol key (start city, income, grown, one way, Western Build) sits along the bottom, with symbols and nouns only.

    The map carries no controls other than its targets. Zoom and full-screen controls sit in a strip just above it. The whole board shown at once would be under half size in the game column, so the map opens at a cover fit that pans, at 1280 px as on the phone.

- **Player tickets.** A card per player, with a stripe in the player's colour, holding:
    - the name and "Cash $n";
    - one line per railroad held, with a certificate per share and "+$n", what those shares pay at the next dividend;
    - the hand as three small counts (CT, OS, PD), dimmed at 0;
    - "Next dividend +$n";
    - fine print "If it ended now $n".

    The acting player's ticket has a border in their colour. At the game end, each line shows that railroad's final payout to the player, and the totals read "Final payoff +$n" and "Final score $n".

- **Railroad ledgers.** One card per railroad, in two columns:
    - a band in the railroad's colour with its short name and "Treasury $n";
    - a shrinking stack of unsold shares, "n left", or an ALL SOLD stamp;
    - a "W [box]" chip once it has a Western Build;
    - rows for Income, Value, Dividend and Final payoff, as figures only.

    Before its auction a railroad reads "In the initial offering".

- **Auctions.** Every player sees the auction in the action area:
    - the share as a certificate, with short name, full name and "One share";
    - a seat card per bidder in bidding order with their bid, where the bidder to act lifts with a gold border and a pass is stamped PASSED;
    - a terms line, "Opened by [name] · Minimum bid $1" in the initial offering, or "Minimum bid $n" in an Offer Stock auction (with "Offered by [name]" when the share is the offerer's own);
    - "Up next" with the railroads still to auction during the initial offering.

    The bidder gets a stepper (−, the amount, +, "Bid $n") and Pass.

- **Waiting view.** For a player who is not acting, the action area lists every action of the last step: the player's action and the system actions it set off, such as the drawn card, the dice and growth, or a sale. A line naming the player being waited on and their decision follows ("Ann is choosing a city to grow").
- **History.** The History tab groups entries by turn: the card (played or drawn), the dice and growth, the railroad choice and builder, and the build or sale with its price. Every line names the player who acted, the turn's own player as well as other bidders ("Rhys bid $11", "You passed"); only dividends and the final payoff, which are the table's, name no one. A jump enters History View at that turn. In History View the header reads "History", the action area describes the step that produced the shown state, and the map, tickets and ledgers show that state. Every line is built from the action's input and metadata, never from patches.
- **Game end.** The panel names the winner, or "[names] share the win" when players tie on the most money, then what ended the game as a short label, "Eighth Pay Dividends" or "Out of cards", and ranks every player by final cash, with equal cash sharing a place (tied winners are all 1st). Final payoffs appear only as figures in the ledgers and tickets. A game the players called or conceded, or one ended for stalling (the platform's calls, `gameSession.gameCall`), shows the platform's `CalledGameEnding` in place of all of this, and the history ends with the call in the platform's words (`CalledGameDescription`). No payoff was paid, so the tickets show cash, holdings and hand counts only, and the ledgers drop the dividend and final payoff rows: nothing is projected.

## Phone layout

Below the `sm` breakpoint the table keeps the platform's default layout: the history controls strip sits above the table, and the sidebar and the game column lie side by side, wider than the screen. The table opens scrolled to its end, on the game column. The platform makes the game column 90% of the screen wide (351 of 390 px), so the sidebar's last 31 px peek in at the left edge, beside an 8 px gap, as a cue that a sideways swipe reaches it. South African Railroads opens the same way, and the title does not override it.

- The game column, top to bottom: a compact turn header with Undo, the action panel, and the map at a cover fit that pans, with double tap for full screen.
- The sidebar holds the Players / History / Chat tabs, with the tickets full width and the ledgers in two columns under them.

Nothing inside the game column scrolls sideways at 390 px. In the panel, button rows wrap, and the four card buttons form a 2×2 grid. The auction certificate shrinks, the seat cards drop to their own row, and the counter strip moves above the prompt. Every control the title draws is at least 34 px tall to tap: the panel's buttons and bid field, Undo, the ledgers' choices and the history's turn headings. The platform's own controls keep the platform's sizes, as they do in South African Railroads: the map's zoom and full-screen buttons (24 px), the sidebar tabs (32 px) and the history strip above the table (22 to 25 px). Map targets are drawn at the map's scale, which zoom and full screen enlarge, and each takes a press over an invisible area wider than it draws: everything within 24 map units of a lit segment's cube circle and of its line (stopping short of a city where other segments meet it, so neighbouring targets never overlap), within 24 map units of a growth city, and a 56 by 48 box around a Western Build box. Only the drawn target and its focus ring show. The city icons and names take no press, so they never cover a target (`mapTargets.spec.ts` checks the geometry on the map; scenarios 5 and 7 press beyond the drawn targets). Hover adds nothing, so every target is a tap target. The map is drawn as one surface at its displayed size (`renderAtViewScale`), never laid out and then scaled.

## Animation

No animation in the pre-alpha. Nothing moves, fades, pulses or transitions: no target, header change, cube placement, dice roll or growth. Targets are static. The map has no filtered shadows. The title adds no replay of its own: the platform's history strip has its "play history" control, which steps through the recorded actions, and each step shows the title's static view of that state.

## Palette

Every colour is a token declared in `src/app.css` under `:root`, which the build scopes to `[data-game-ui="prairie-railroads"]`. Components name tokens, never a raw colour.

| Token                   | Meaning                                                   |
| ----------------------- | --------------------------------------------------------- |
| `--pr-ink`              | Text, outlines, dark buttons                              |
| `--pr-ink-soft`         | Secondary text                                            |
| `--pr-muted`            | Labels, fine print                                        |
| `--pr-line`             | Card borders, dividers                                    |
| `--pr-table`            | The table behind everything                               |
| `--pr-panel`            | Panels, tickets, ledgers, buttons                         |
| `--pr-pill`             | Counter pills, alternate ledger rows                      |
| `--pr-paper`            | The map's paper                                           |
| `--pr-board-frame`      | The frame round the map                                   |
| `--pr-gold`             | Anything selectable: dashed borders, lifted bidder, chips |
| `--pr-gold-fill`        | The pale fill of a selectable thing                       |
| `--pr-stamp`            | PASSED and ALL SOLD stamps                                |
| `--pr-track`            | An unbuilt segment                                        |
| `--pr-cube`             | An empty cube circle's outline                            |
| `--pr-start`            | A start city                                              |
| `--pr-grown`            | A grown city's ring                                       |
| `--pr-grid`             | Grid numbers and letters                                  |
| `--pr-card-ct`          | Construct Track cards                                     |
| `--pr-card-os`          | Offer Stock cards                                         |
| `--pr-card-pd`          | Pay Dividends cards                                       |
| `--pr-on-railroad`      | Text on a railroad's colour                               |
| `--pr-railroad-<short>` | Each railroad's colour (the CRIP's is black)              |

Seat colours come from the session's colour helpers (`gameSession.colors`) and the title's seat palette, so a viewer's preferred colour carries through. The title opts out of the site's colour-blind palette, whose white, grey and dark brown would sit too close to the board's own neutrals; its seat palette is kept apart from every other colour instead. No railroad, and no other non-player element, is drawn in a colour close to a seat colour or to gold (`palette.spec.ts`).

## Visual intents

Each intent belongs to exactly one machine state and one player, the one who acts in it. Other viewers see the state in the waiting view without targets.

1. **Bid in an auction** (Bidding). The bidder to act gets the stepper and Pass, and their seat card lifts. The railroad being auctioned keeps a solid gold border in the ledgers. Nothing on the map is interactive.
2. **Lay the free first segment** (FreeBuild). The listed open segments get a gold halo, a dashed gold cube circle and a "+$n" income chip, and become targets. A lone option is laid automatically, with no highlight.
3. **Choose a card** (ChoosingCard). The hand's CT, OS and PD buttons with a count above 0, plus Draw when the deck has cards, get a dashed gold border. The map has no targets.
4. **Choose a growth city** (ChoosingGrowth). The cities the chart allows get a dashed gold ring on the map and become targets. The panel offers the same cities as buttons, each listing the railroads that would gain ("MKT +$2 · SLSF +$1"). Tapping the ring or the button is the same choice.
5. **Choose the building railroad** (ConstructingTrack, before a railroad is chosen). The railroads the player may choose get a dashed gold ledger and a panel button with their treasury. A lone own railroad that can build is chosen automatically, and nothing is highlighted.
6. **Hand the build over** (ConstructingTrack, player controls no railroad that can build). Every railroad that can build is shown as in intent 5, even when only one can. After a railroad with tied controllers is chosen, the panel asks "Who builds for [railroad]?", with a button per controller.
7. **Build track** (ConstructingTrack or DelegatedBuild, railroad chosen). Every buildable single segment gets the halo, the dashed cube circle and its "+$n" chip. A Western Build box the railroad may take gets a dashed gold border and a cost chip ("$15"). A drawn Construct Track lights single segments only, with no box. The panel shows "Build for [railroad]: choose a lit segment or box." and the price chips that apply.
8. **Complete a double build** (same states, first segment chosen). The first segment's cube sits on it in the railroad's colour with a gold ring, on a dashed line. Only the segments that legally continue it stay lit. The Western Build box is unlit. The panel offers "Build one segment · $5". Tickets and ledgers show figures as if the first segment were built.
9. **Choose a share to offer** (OfferingStock, before the offer). The railroads with an offerable treasury share get a dashed gold ledger and a panel certificate with "min $n". The player's own shares follow under "Yours". From a drawn card, only the railroads with the most unsold shares are offered, and "Yours" is absent.

## Coexistence and precedence

Only one intent is live at a time, because each belongs to exactly one machine state. Within intents 7 and 8, the double-build stage wins: once a first segment is chosen, intent 7's other targets and the box are unlit until the stage is popped. During any auction the auctioned railroad's selected border stays, whatever else the ledgers show. The growth result line (dice and grown city) is not an intent. It is panel text that stays above the railroad choice and the build prompt until the card's turn ends, and it never changes the map.

## Shared visual state

| State                                                              | Producer                                             | Consumers                                                                                             | Lifetime                                                   | Validity                                                                                                                                           |
| ------------------------------------------------------------------ | ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Build selection (railroad, then the first segment of a double)     | The session's staged selection, railroad stage first | Map (lit segments, pending cube, box), ledgers (selected border, figures as if built), tickets, panel | Cleared when a new state is published; Undo pops one stage | A stored railroad applies only while it is still an option and a build state is active. A lone railroad is an automatic stage that Undo never pops |
| Delegation selection (railroad, then builder when controllers tie) | The same staged selection                            | Ledgers, panel                                                                                        | As above                                                   | As above                                                                                                                                           |
| Shown state (the state as if the pending first segment were built) | Derived from the build selection                     | Every income, value, dividend, payoff and ticket figure                                               | While the first-segment stage exists                       | Follows the build selection                                                                                                                        |

History View shows none of these: `canAct` is false, so there are no targets and no staged selections, and the action area, map, tickets and ledgers show the displayed state.

## Render ownership

- The map is one SVG. City names are placed once from the map data, kept clear of city icons, cube circles, segment lines, Western Build boxes and leaders, and other names (`mapLabels.spec.ts`).
- Income chips sit beside their cube circle, on the side away from the line, and above the segments. The Western Build cost chip sits above and to the right of its box, clear of the next box's letter.
- The zoom and full-screen controls sit outside the map's drawing, so they never cover a label.
- In full screen the action area comes inside the wrapper's toolbar, so play goes on.

## Verification scenarios

Each scenario names its starting state, input and expected result, and is automated as a named fixture at desktop (1280 px) and phone (390 px, touch) unless marked manual. Place names below are examples; the fixtures use the map the title ships. The fixtures are the dev harness's scenarios in `src/scenarios` (its README maps each to its scenario number); the specs are `tests/contract.spec.ts`, with scenario 17 in `tests/phone.spec.ts`. The fixtures come from games of random legal moves, or of the scripted player, so a spec reads the seats, railroads and figures of its fixture rather than the example names below.

1. **Initial auction.** CRIP auction opened by Rhys, Rhys $8, Ann $10, Tovah passed, Dana to act with $70. Expected: CRIP certificate, seat cards in order Rhys, Ann, Tovah, Dana, with Dana lifted and Tovah stamped PASSED; "Opened by Rhys · Minimum bid $1"; "Up next" ATSF, KP, MKT, SLSF, MP; stepper at $11, capped at $70; no Undo. Other seats see the same panel without stepper or Pass.
2. **Free first segment.** Ann won CRIP. Expected: the CRIP's free first segments lit, each with its "+$n". Choosing one builds it; the CRIP ledger shows that income. Undo after building reverses only the build.
3. **Choose a card.** Dana holds CT 5, OS 3, PD 1, with 12 cards in the deck. Expected: four buttons with those counts and "12 left", and "PD 2 of 8 · Deck 12". With PD 0, no PD button. With an empty deck, no Draw.
4. **Growth result.** Dana plays CT and rolls 3 then 4; the chart's primary city has not grown. Expected: dice 3 · 4, "[City] grew", a "+$n" badge per railroad that gains; the city ringed with its grown income; no Undo, because the roll is a barrier. Waiting players see the same dice and city in their waiting view.
5. **Growth fallback.** Ann draws CT and rolls 1 then 5; both cities in the row have grown. Expected: "[City] and [City] have grown", the allowed cities ringed on the map and offered as buttons with their gains. Tapping a ring equals pressing its button. No Undo.
6. **Railroad choice.** After scenario 4, with Dana controlling two railroads that can build. Expected: two dashed ledgers and two buttons. Choosing ATSF shows Undo, and Undo returns to the choice.
7. **Build targets.** ATSF chosen. Expected: every open segment touching ATSF's cities lit with its income chip. A one-way segment whose tail ATSF does not reach is not lit. A Western Build box ATSF may take is lit with "$15" while no Western Build is on the board, and with "$20" when one other is.
8. **Drawn Construct Track.** As scenario 7 from a drawn card. Expected: single segments only, with no box and no second-segment stage.
9. **Double in progress.** A first segment picked. Expected: pending cube with gold ring; only the segments that continue it lit; box unlit; "Build one segment · $5"; ATSF's income and dividend in the ledger, and Dana's next dividend, as if the first segment were built. Undo removes the first segment and restores scenario 7. Tapping the pending segment again also deselects it.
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
