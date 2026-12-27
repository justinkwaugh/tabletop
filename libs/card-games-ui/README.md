# @tabletop/card-games-ui

Shared Svelte presentation for the card-game family, built on `@tabletop/card-games` and
`@tabletop/frontend-components`. It is empty for now: the hand, seats, trick area, card
flights and score sheet arrive in slices V1–V3 of the
[development slices](../../research/card-games/development-slices.md).

Card faces, packs and art preferences stay with each title behind a face adaptor. Follow
the [card-games design rule](../../docs/agents/card-games-design.md),
`docs/game-ui-layout.md` and `docs/phone-rendering.md`.

Run `pnpm --filter @tabletop/card-games-ui build` to package it into `dist`.
