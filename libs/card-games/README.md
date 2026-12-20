# @tabletop/card-games

Shared deterministic logic for the card-game family, built on `@tabletop/common`. It is
empty for now: modules arrive slice by slice, following the
[development slices](../../research/card-games/development-slices.md).

The library supplies Actions and Machine State Handlers in two layers
([ADR 0001](docs/adr/0001-layered-library-with-title-named-moves.md)):

- a **Base Layer** any card game can use: Cards and Decks, Zones and their Visibility,
  Dealing, drawing, Transfers, simultaneous choices, Seats, Sides and results;
- optional **Procedures**: trick play, Exchanges, bidding and Announcements, scoring,
  online-play System Actions, and later the Climbing Round.

Titles name their own Actions, choose which Procedures to use, and own their Contracts,
scoring formulas and special cards. The vocabulary is in [CONTEXT.md](CONTEXT.md); every
design follows the [card-games design rule](../../docs/agents/card-games-design.md).
Königrufen and Doppelkopf are the first consumers, and Hearts is the first title to be built
from the library.

This package has no browser or UI dependencies; serialized Game State and Actions remain
JSON-compatible.

Run `pnpm --filter @tabletop/card-games build` to emit JavaScript and declarations into
`esm`, `check` to check types, and `test` for the specs.
