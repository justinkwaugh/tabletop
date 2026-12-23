# @tabletop/card-games

Shared deterministic logic for the card-game family, built on `@tabletop/common`. Modules
arrive slice by slice, following the
[development slices](../../research/card-games/development-slices.md).

The library supplies Actions and Machine State Handlers in two layers
([ADR 0001](docs/adr/0001-layered-library-with-title-named-moves.md)):

- a **Base Layer** any card game can use: Cards and Decks, Zones and their Visibility,
  Dealing, drawing, Transfers, simultaneous choices, Seats, Sides and results;
- optional **Procedures**: trick play, Exchanges, bidding and Announcements, scoring,
  online-play System Actions, and later the Climb.

Titles name their own Actions, choose which Procedures to use, and own their Contracts,
scoring formulas and special cards. The vocabulary is in [CONTEXT.md](CONTEXT.md); every
design follows the [card-games design rule](../../docs/agents/card-games-design.md).
Königrufen and Doppelkopf are the first consumers, and Hearts is the first title to be built
from the library.

## Cards and Decks

A title describes its Card Definitions as constants, with whatever facts of its own it needs,
and builds a `Deck` from them:

```ts
const Pack = new Deck([
    { suit: 'clubs', rank: 'Q', copies: 2, points: 3 },
    { rank: 'joker', points: 0 }
])

Pack.cards // clubs-Q-1, clubs-Q-2, joker, in the order of the definitions
Pack.card('clubs-Q-2').points
Pack.cardIdSchema // accepts exactly these IDs, for Game State and Actions
```

Saved games store Card IDs, so once a title is released, renaming a suit or rank or going from
one Copy to several makes its stored games unreadable. Shuffling starts from the order of
`cards`, so reordering the definitions changes what a seed deals. A title whose options strip cards or packs builds its largest Deck
once and filters `cards`, so every Card keeps its ID.

Strength, trumps and point counting depend on more than the Card, so the `Deck` leaves them to
the title.

## Zones

A title declares each Zone's Cards in its own state schema, with the Visibility its rules
need, and a `Zone` names those fields and moves the Cards:

```ts
const PlayerState = Type.Object({
    hand: Visibility.protect(Type.Array(CardIdSchema), { policy: Visibility.Policy.Owner }),
    handCount: Type.Integer({ minimum: 0 })
})

const Hand = new Zone({ cards: 'hand', count: 'handCount' })

Hand.add(player, ['clubs-Q-1']) // handCount follows
Hand.remove(player, ['clubs-Q-1']) // fails if a Card isn't there
Hand.knownCards(player) // fails if the viewer can't see the Cards
```

Give a hidden Zone a public count when players may know how many Cards it holds; the count is
optional. When part of a hidden Zone is public, such as laid-away trumps or melds, keep those
Card IDs in a second, public Zone beside it. A hand that opens during play needs only a policy with
a condition, such as `Visibility.Policy.stateEquals`.

Common's `DrawBag` suits a bag of pieces, but it always hides its contents from everyone and
stores its own shape, so Cards use Zones.

## Development

This package has no browser or UI dependencies; serialized Game State and Actions remain
JSON-compatible.

Run `pnpm --filter @tabletop/card-games build` to emit JavaScript and declarations into
`esm`, `check` to check types, and `test` for the specs.
