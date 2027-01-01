import type { Space } from '@tabletop/card-territory'

// The cards under a space's top one lie each turned a little from square, as cards laid down one on
// another by hand do, so what is under shows round the top one's edges. The top card lies square,
// for the pyramids and coins on it.

// A card under another: how far it is turned, in degrees.
export type PiledCard = { readonly cardId: number; readonly lean: number }

// The deepest cards of a tall pile go undrawn, all but hidden as they are by those over them.
const DRAWN = 3
// The least a card leans, and how much further some do. Any more and its corners would lie over the
// neighbouring cards.
const LEAST = 4
const MORE = 1.6
const GOLDEN = 0.618034

// The cards under the top one of `cards`, from the bottom up. A card keeps its lean while it lies
// there, however many are laid over it, and leans the other way from the one it lies on.
export function piledUnder(cards: readonly { cardId: number }[]): PiledCard[] {
    return cards
        .slice(0, -1)
        .map(({ cardId }, index) => ({
            cardId,
            lean: (index % 2 === 0 ? 1 : -1) * (LEAST + MORE * ((cardId * GOLDEN) % 1))
        }))
        .slice(-DRAWN)
}

// Every card lying under another, by its id.
export function piledCards(
    spaces: readonly Space[],
    stackAt: (space: Space) => readonly { cardId: number }[]
): Map<number, PiledCard & { readonly space: Space }> {
    return new Map(
        spaces.flatMap((space) =>
            piledUnder(stackAt(space)).map((card) => [card.cardId, { ...card, space }])
        )
    )
}
