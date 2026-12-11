# UR, 1830 BC table interaction and visual contract

## Visual intents

- **Spotlight.** Hovering a state's card in the States panel lights that state's land on the map; hovering a nation's card in the Nations panel lights that nation's homeland. Everything
  else on the map dims under one flat dark wash, pieces included. The map's choice marks and the
  canal being laid out stay above the wash, undimmed and pressable. The cards, the technology column
  and the market are unaffected. There is no keyboard or touch path; the state names are not printed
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

The map owns the wash: a frame-sized path with the spotlit land cut out by the even-odd rule,
inside the map's frame clip, above the pieces and below the choice marks.

## Verification scenarios

- Settlement second round: hover the Sumer card. Sumer's land shows in full colour,
  the rest of the map is dimmed; move off the card and the map is whole again.
- Same position: hover the Sumer card and press a lit choice outside Sumer; the choice is taken.
- Same position: hover the Eridu card. Its three homeland areas on the bottom edge show in full
  colour, the rest of the map is dimmed.
- Same position: hover an area of First Akkadians land; the tooltip reads "Akkad · First Akkadians".
- State turn mid-game: step back five actions. The line reads "Ninsun settled a forest in Urartu
  for 82 SPL" and that forest is outlined; step back once more and both stay.
- Risky sites: press Reservoir. Eleven areas stay lit, seven of them outlined red, and the panel
  line says building there would make a Southern invasion possible, or certain.
- Invasion within reach: build on the red site. The invasion warning appears as the panel's top
  band and the sea forecast turns red with its range.
- Raising money for a crew: the panel reads Crew cost 400, Treasury pays 110, You pay 290, To
  raise 59. Gudea's land has red outlines; press one and it fills red, the figures add This sale
  67 and You keep 8, and land of the same kind that would raise more than needed is no longer
  marked. After the sale the panel offers only Hire a crew.
