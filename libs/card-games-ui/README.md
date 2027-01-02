# @tabletop/card-games-ui

Shared Svelte presentation for the card-game family, built on `@tabletop/card-games` and
`@tabletop/frontend-components`. The score sheet arrives in slice V3 of the
[development slices](../../research/card-games/development-slices.md).

## Card faces

`CardFrame` draws one card: its edge and corners, the gold ring of a card that may be chosen, the
raised green one of a chosen card, and the shade over a card that may not be. The title gives it a
name, a `CardShape` and the face to draw inside, as pictures, SVG or text. A card back is a frame
too. `--card-w` sets the size of the place a card stands in, and `--card-paper` its paper.

`CardImage` is a face made of one picture. It asks again for a picture that fails to load, then
shows the card's name instead. `prefetchCardArt` fetches a pack ahead.

## The hand

`Hand` lays out one overlapping row and opens the card in focus, under the mouse, or picked. It
draws no cards itself: the title passes a `card` snippet, so a hand may show faces, backs or cards
either way up.

- **Order:** `cardIds` are shown as given. A title sorts them first, or leaves a fixed order alone.
- **Choosing:** the title's snippet says which cards are selectable, chosen or dimmed, and what a
  click does. One-click, two-click and choosing several cards all stay in its Game Session.
- **Dragging:** cards in `draggable` may be dropped anywhere in the element marked `data-drop-zone`
  above the one marked `data-drop-edge`, which calls `ondrop`.
- **Sliding:** bind `slides` to the Game Session and turn it off in `beforeNewState`, so a new state
  places its cards at once and only the title's animators move them.

## The table

`tableLayout` places two to seven seats, and each seat's card in the trick, clockwise from the
viewer. The title positions the table, the trick and the viewer's own seat; it may pass its own
places.

- **`SeatRing`** stands the other players' seats round the table. `--seat-top`, `--seat-side`,
  `--seat-upper` and `--seat-step` set their distances. On a `narrow` table of five or six, the
  viewer's neighbours stand lower, clear of the seats across the top.
- **`TableSeat`** shows a name, the chips and badges the title gives it, what the seat has won, and its cards: `CardBacks`, or an open hand of the title's.
  The pile counts cards, or tricks where those decide the game, lying crosswise then, and never points: players keep track
  of those themselves.
- **`TrickArea`** draws the trick, and a won one with its losing cards shaded and, beside the winning
  card, what it gains: "+1" where the contract counts tricks, its points where it counts points. The
  title says which (`outcome`), or gives a caption of its own.
- **`FlyingCards`** draws cards crossing the table.

## Card motion

`CardPlaces` is the one registry of where cards are drawn; a title with more places, such as a
talon, extends it. `CardFlights` sends cards between them. The Game Session owns both, with the
animators it calls in `onGameStateChange`:

- **`TrickAnimator`** brings each card to the trick, marks the winner, and sweeps the trick to the
  winner's pile, at once or at the next lead (`keepsTricks`). Undo and history move every card
  straight to its new place within 200ms. Call `settle()` in `beforeNewState`.
- **`DealAnimator`** sends out the packets of the title's deal in the order dealt.

Timings are defaults a title may override. Moves of a title's own, such as a talon or cards laid
away, stay with the title and use the same places and flights.

Card faces, packs and art preferences stay with each title behind a face adaptor. Follow
the [card-games design rule](../../docs/agents/card-games-design.md),
`docs/game-ui-layout.md` and `docs/phone-rendering.md`.

Run `pnpm --filter @tabletop/card-games-ui build` to package it into `dist`.
