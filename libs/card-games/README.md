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
Königrufen is the first consumer and Coiffeur Jass the second; Doppelkopf follows. Hearts plays
on the library in its [tests](src/tricks/hearts.spec.ts), by its rules alone.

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

## Dealing

A deal schedule is a list of Packets, in the order they go round the table. `dealPackets`
hands out shuffled Cards by it:

```ts
const round = packetForEach(seats, 3)
const { packets, rest } = dealPackets<string | typeof Skat>(shuffled, [
    ...round,
    { to: Skat, size: 2 },
    ...packetForEach(seats, 4),
    ...round
])
```

The title chooses what `to` is, such as a Player's ID or a Zone, shuffles with the protected
PRNG, and puts each Packet where it belongs. `rest` is what the schedule leaves: a Stock, a
turned Card, or the Cards for the second half of a deal that bidding interrupts.

Seats need nothing from this library. Common's `turnOrderFrom` lists them from Forehand, and
`nextPlayer` finds the next Dealer or, with a condition, the next Player still holding Cards.

## Moves the game makes itself

`SystemActionHandler` runs a Machine State in which the game makes one of the title's own
moves without asking anyone, such as dealing or turning up a Talon, and then goes on to the
state the title names. Naming the same state again repeats the move, as a redeal does.

```ts
[MachineState.Dealing]: new SystemActionHandler(DealHand, () => MachineState.Bidding)
```

## Trick play

A title keeps the Trick in play and the completed ones in its state as `trick` and `tricks`,
with schemas made for its own cards. `cardContributionSchema` is one Card per Contribution; a
title whose Contributions hold several Cards or a declared value gives `trickSchema` and
`completedTrickSchema` a schema of its own. The records and `TrickPlayHandler` take either;
legal play, `winningContribution` and `cardsInTricks` are for one Card each.

A `Ranking` says which Effective Suit each Card has and which Card beats which. It is made
from the Ranking Context whenever it is needed, so it may change between two Tricks:

```ts
const ranking = rankingBy({
    suitOf: (cardId) => (isTrump(cardId) ? 'trump' : Pack.card(cardId).suit),
    strength: strengthIn(contract),
    trump: 'trump'
})
```

Of two equal Cards the first wins. A Card for which `suitOf` gives nothing, such as a Jester
or the Excuse, loses to any Card of a suit, even when it leads. For another tie rule, or a card
with powers of its own, wrap `beats`.

Legal play is a list of rules, each narrowing what the ones before it left of the Hand:

```ts
legalCards({ hand, plays, ranking }, [
    onLead(ifAble((cardId) => !isHeart(cardId))), // no Heart led while another suit is held
    followSuit,
    whenVoid(ifAble(isTrump)), // without the suit led, a trump
    beatIfAble
])
```

`ifAble` binds only a player who can meet the obligation. A title's own `PlayRule` sees the
Hand, the Trick so far with who played what, and the Ranking, and may leave no Card at all.
[legalPlay.spec.ts](src/tricks/legalPlay.spec.ts) writes the rules of Doppelkopf, Belote,
Jass, Euchre and Tarot this way.

`addToTrick` adds a Contribution and completes the Trick once it holds `size` of them.
`startTrick` begins the next, and the title calls it, so the title decides who leads and what
happens to the Cards between Tricks:

```ts
const won = addToTrick(this, { playerId, cardId }, { size: 4, winnerOf })
if (won !== undefined && !this.isHandOver()) {
    startTrick(this, won.winnerId)
}
```

`TrickPlayHandler` runs the Machine State in which each player in turn makes the title's own
move, and asks the title where to go after each. The title is told of a Trick just won, so it
can visit a state of its own before the next lead:

```ts
[MachineState.Playing]: new TrickPlayHandler(PlayCard, ({ gameState }, won) =>
    won !== undefined && gameState.givesTalonCard()
        ? MachineState.GivingTalonCard
        : gameState.isHandOver() ? MachineState.EndingHand : MachineState.Playing
)
```

Every Trick so far has one winner and a size known from its lead. Ranked places, a Trick
nobody wins and one that closes early wait for a title that needs them. So does a Card that
frees the whole Trick when led, as a Wizard does: `ledSuit` takes the suit of the first Card
that has one, so `followSuit` would bind the players after it, and the title needs a rule of
its own.

## Development

This package has no browser or UI dependencies; serialized Game State and Actions remain
JSON-compatible.

Run `pnpm --filter @tabletop/card-games build` to emit JavaScript and declarations into
`esm`, `check` to check types, and `test` for the specs.
