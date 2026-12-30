# @tabletop/card-games-ui

Shared Svelte presentation for the card-game family, built on `@tabletop/card-games` and
`@tabletop/frontend-components`. Seats, the trick area, card flights and the score sheet arrive in
slices V2 and V3 of the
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

Card faces, packs and art preferences stay with each title behind a face adaptor. Follow
the [card-games design rule](../../docs/agents/card-games-design.md),
`docs/game-ui-layout.md` and `docs/phone-rendering.md`.

Run `pnpm --filter @tabletop/card-games-ui build` to package it into `dist`.
