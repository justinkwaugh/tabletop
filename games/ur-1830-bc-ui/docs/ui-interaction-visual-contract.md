# UR, 1830 BC table interaction and visual contract

## Visual intents

- **Spotlight.** Hovering a state's card in the States panel lights that state's land on the map; hovering a nation's card in the Nations panel lights that nation's homeland. Everything
  else on the map dims under one flat dark wash, pieces included. The water's drops, the held
  water and the sea's figure stay above the wash, undimmed. The map's choice marks and the
  canal being laid out stay above the wash, undimmed and pressable. The cards, the technology column
  and the market are unaffected. Only a mouse lights a land: a tap on a phone or tablet does not, since
  the wash would stay on after the finger lifts and hide the map. There is no keyboard path; the state names are not printed
  on the map, so the spotlight is how a player finds a state's land.
- **Area tooltip.** Hovering an area of the map names its state and what holds it: a river, an
  independent nation's homeland, a player's land, or nothing more for open land. A waterwork's
  own tooltip names its state, its era and what its figure means.
- **History trace.** While History View shows a step, the areas it happened in carry a light
  outline on the map: the area settled or sold, the canal's course, the waterwork's site,
  the water's areas, or a nation's homeland when it changes hands. Steps the history line does not
  record, such as a turn ending by itself, keep the line and the outline of the step before them.
  Text names areas by land and state ("a forest in Sumer"), never by grid reference.
- **Operating state.** The card of the state taking its turn carries a gold outline in the States
  panel for the whole of that turn.
- **Sea forecast.** A pill on the board's bottom edge, centred under the river's mouth, gives the
  water the coming rainy season sends to the sea as the board stands, a figure or a range, then a
  down arrow. It turns red when that water can come to nothing; its tooltip explains the figure.
- **Watching the division.** While the nations are divided, a player who is not deciding sees the
  same nation table in the waiting panel: the treaty nation, every offer, and during an auction
  the high bid and the bidders, with no Take, Offer, Bid, Pass or Withdraw controls. The line
  under the last move names who is deciding and on what.
- **Player cards.** Under each player's name, one line: their money, four squares in the market's
  colours and order (desert, savannah, forest, hills) with the areas they hold of each type
  (an empty type faint), and their own ownership marker beside the markers they have left. The
  squares are centred, so they line up from card to card. The land's value at market price sits
  under the Land label, at full strength.
- **Cards left.** Each era's stack in the technology column carries the cards it has left as a
  bold figure in a red disc with a cream ring on the stack's top-right corner, large enough to
  read on a phone at the table's ordinary zoom; its tooltip says "5 of 6 cards left". An era
  with no limit says "unlimited" in its band, and a spent era "none left", with no disc.
- **Autopass.** In the settlement phase a player can set their turns to pass by themselves for
  the rest of the phase, on their own turn (below the action panel's divider) or while waiting.
  Autopass opens the changes that stop it, outbid for primogeniture and a rival tying or taking
  a state they rule ticked, land sold and Barahshum dissolved not, with an Enable button;
  enabling closes them, and on their own turn passes at once, or, in a turn they have bought or
  sold in, says it starts on their next turn. Both panels share one set of ticks. While it
  stands the one button reads Stop autopass. When a change stops it, the turn it stops at opens
  with "Autopass stopped." and why, and only that turn; Autopass reopens with the ticks they
  had. Only its player sees it; its passes read as ordinary passes. Undoing Enable on their own
  turn takes it back with its pass.
- **Invasion warning.** While the board as it stands allows a Southern invasion, a red band across
  the top of the action panel says whether it is possible or certain, and that it ends the game.
- **Crew ledger.** While a state must hire its crew and the monarch has to pay part of it, the
  panel shows figures, not sentences: Crew cost, Treasury pays, You pay; while selling to raise the
  money, also This sale and then To raise (red) or You keep.
- **Choice marks.** Areas a press can act on stay bright while the rest of the map dims. Land to
  sell has a red outline; land a sale under way can add to also has a plus; land picked for the
  sale is filled red. A waterwork's sites that would make a Southern invasion possible or certain
  have a red outline but stay as bright as the safe ones, since they can be pressed, and the
  panel line says which; no site is marked so once the invasion is already certain.
- **Water send button.** While water is being distributed, a small round button sits on the
  waterwork's own token: the water still to place, or an arrow once it can be sent. It keeps its
  size as the board zooms.
- **Cost tags.** Land bought or sold raises a small tag from its area with the price paid or
  received, which fades. Only actions show them; undo and stepping through history do not.
- **Order of development.** The strip's state chips move when the order changes: a state joining
  pops in, one dropping out falls away, the rest slide, after the ownership marker that caused it
  lands. Undo and history make the same changes quickly.

## Coexistence and precedence

- Spotlight and map choices coexist: the wash lies under the choice marks, so a choice outside the
  spotlit state stays bright and pressable.
- Spotlight and area tooltips coexist; the wash takes no pointer input.
- The invasion warning, the sea forecast's red and the risky-site marks all read the same
  forecast, so they agree. None shows while the water flows or is being distributed, or once
  the game has ended.
- The history trace only shows in History View, where there are no choices; it takes no pointer
  input and stays above the spotlight wash, like the choice marks.

## Shared visual state

`spotlight` on the session, a state or a nation:

- **Meaning:** the land the map spotlights: a state's land or a nation's homeland.
- **Producers:** the state cards and the nation cards, on pointer enter and leave, including the
  nation card a player's seal shows when one of their nations is pressed. **Consumer:** the
  map.
- **Drives:** the dimming wash and its cut-out only.
- **Lifetime:** cleared when the pointer leaves the card, when the cards unmount, or when a seal's
  nation card closes.
- **Validity:** always valid; every state has land and every nation a homeland, dissolved or not.
  It does not depend on game state, so it holds unchanged across Live View, History View,
  navigation and replay.

`historyStep` and `historyTrace` on the session, derived from the history being viewed:

- **Meaning:** the latest recorded step up to the position shown, and the areas it happened in.
- **Producers:** none; derived from `isViewingHistory` and the actions that led to the shown state.
  **Consumers:** the history line in the action area, and the map's marks layer.
- **Lifetime and validity:** exists only in History View; empty in Live View.

## Render ownership

The map owns both washes, above the pieces and below the water layer, the sea's figure and the
choice marks: the spotlight wash, a frame-sized path with the spotlit land cut out by the
even-odd rule, and the choice wash over the areas without a mark while a choice is made. State
borders lie over both washes, so a dimmed state keeps its border, with gaps where the rivers,
canals and nation names cross them.

## Verification scenarios

Each scenario names its harness scenario, the input, what shows, what shows after cancelling or
leaving, and how it is checked. Automated ones are in `tests/contract.spec.ts` (and
`tests/table.spec.ts`, `tests/phone.spec.ts`); manual ones are checked in the harness.

1. **Spotlight.** Settlement second round. Hover the Sumer card: Sumer's land shows in full
   colour, the rest of the map is dimmed. Leave the card: the map is whole again. Automated.
2. **Spotlight with a nation.** Same position: hover the Eridu card. Its three homeland areas on
   the bottom edge show in full colour, the rest is dimmed; leaving the card clears it. Manual.
3. **Spotlight and choices.** Same position, a state spotlit as a seal's nation card leaves it:
   press a lit area outside the state. The purchase is made through the wash; closing the card
   clears the wash. Automated.
4. **Area and waterwork tooltips.** Same position: hover an area of First Akkadians land; the
   tooltip reads "Akkad · First Akkadians". Hover a waterwork: its state, era and figure. With a
   state spotlit the tooltips still show. Leaving the area hides it. Manual.
5. **History trace.** State turn mid game: step back once. The line reads "Ninsun dug 1 canal in
   Persia" and the canal's two areas are outlined; with a state spotlit the outline lies above
   the wash. Step back through the passes and bids: no outline, nothing to press. Go to current:
   the outline is gone and the choices return. Automated (outline, order, exit); the wording is
   manual.
6. **Operating state.** State turn mid game: the card of the state taking its turn, and only it,
   has the gold outline. Ending the turn moves it to the next state. Automated (outline); the
   move is manual.
7. **Sea forecast.** Settlement second round: the pill shows under the river's mouth. Water to
   distribute: no pill while the water flows. Game end: no pill. Automated.
8. **Choice marks and invasion warning.** Invasion within reach: press Reservoir. Red-outlined
   sites stay as bright as the safe ones. Press a red site: the invasion warning is the panel's top
   band and the sea forecast turns red. Undo: the warning and the red go. Automated.
9. **Choice marks, cancelled.** Risky sites: press Reservoir. Eleven areas stay lit, seven of them
   outlined red, and the panel line says building there would make a Southern invasion possible,
   or certain. Undo: the card is put back, no area is marked, no action was taken. Automated
   (marks, Undo); the counts and wording are manual.
10. **Crew ledger and sale marks.** Raising money for a crew: the panel reads Crew cost 400,
    Treasury pays 110, You pay 290, To raise 59. Gudea's land has red outlines; press one and it
    fills red, the figures add This sale 67 and You keep 8, and land of the same kind that would
    raise more than needed is no longer marked. Press the picked land again: it is unpicked and
    the figures return. After the sale the panel offers only Hire a crew. Automated (ledger, pick);
    the figures, unpicking and the sale are manual.
11. **Dig path marks.** Risky sites: press Dig M. Every area the canal can start from is lit;
    a press marks it as the course and lights the areas it can run on to; Undo takes back the last
    pick, and the next Undo the crew. Manual.
12. **Water marks and the send button.** Water to distribute: the button on the waterwork's token
    shows the water left; land to irrigate and pumps are lit. Place all of it: the button shows an
    arrow and sends the water. The division is one draft, so Undo drops all of it. Automated
    (count, disabled, marks); placing and Undo are manual.
13. **Remove marks.** A harvest stored by a state with more than one waterwork it could give up:
    press Store it and those waterworks are lit; Undo puts the choice back. With one or none the
    store goes through at once (Harvest to use). Manual; no scenario yet reaches the choice.
14. **Cost tags.** Settlement second round, with motion: buy land. A tag with the price rises
    from the area and fades. Undo: no tag. Automated.
15. **Order of development.** State turn mid game, with motion: step back and forward over a
    purchase that changes the order. The chips slide, pop in or fall away after the marker lands;
    stepping through history makes the same changes quickly; a rapid run of steps ends with the
    strip matching the state shown. Manual.
16. **Nothing to press in history or after the end.** State turn mid game: step back; no area
    is lit. Game end: no area is lit, no forecast or warning shows. Automated (history); the
    ending is manual.
17. **Watching the division.** Dividing the nations, in Non-active view: Gudea's offer on Der
    shows in the waiting panel's table, the line names Ninsun deciding on Ashur, and nothing in
    the table can be pressed. Nation auction, in Non-active view: the high bid and the bidders
    show with no Bid or Withdraw. Automated.
18. **Player cards.** State turn mid game: each card's four squares, in the market's order, give
    the player's areas of each type, and the Land label carries the land's value in SPL, both as
    the logic counts them. Automated.
19. **Cards left.** State turn mid game: each limited era's disc gives the cards it has left, as
    the logic counts them; the unlimited era has no disc and says so in its band. Automated.
20. **Autopass.** Settlement second round: Ninsun opens Autopass, sees the two default stops
    ticked and the other two not, and enables it; her turn passes. Ishbi bids, the others pass:
    Ninsun's turn opens with "Autopass stopped. Ishbi outbid you for primogeniture."; once she
    passes, the waiting panel no longer says so. In Non-active view after enabling, Ninsun sees
    Stop autopass and pressing it ends the autopass. Undo after enabling gives Ninsun her turn
    back with no autopass. Automated.
