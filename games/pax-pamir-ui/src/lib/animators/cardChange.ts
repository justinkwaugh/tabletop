import type { HydratedPaxGameState, MarketCard } from '@tabletop/pax-pamir'

export type MarketPlace = { row: number; column: number; card: MarketCard | null }

// Every card on the table by where it lies: the market's places, and each player's cards in order.
export type CardsLaid = {
    market: readonly MarketPlace[]
    hands: Readonly<Record<string, readonly number[]>>
    tableaus: Readonly<Record<string, readonly number[]>>
}

export type CardSpot = 'market' | `hand:${string}` | `tableau:${string}`

export type LaidCard = { spot: CardSpot; cardId: number }

export type CardChange = {
    // Both positions at once: the cards that leave still where they lay, those that come already
    // where they will lie.
    both: CardsLaid
    leaving: LaidCard[]
    coming: LaidCard[]
}

export function cardsLaid(state: HydratedPaxGameState): CardsLaid {
    return {
        market: state.market.flatMap((cards, row) =>
            cards.map((card, column) => ({ row, column, card }))
        ),
        hands: Object.fromEntries(state.players.map(({ playerId, hand }) => [playerId, hand])),
        tableaus: Object.fromEntries(
            state.players.map(({ playerId, tableau }) => [
                playerId,
                tableau.map(({ cardId }) => cardId)
            ])
        )
    }
}

function laidIn({ market, hands, tableaus }: CardsLaid): LaidCard[] {
    return [
        ...market.flatMap(({ card }) =>
            card ? [{ spot: 'market', cardId: card.cardId } as const] : []
        ),
        ...Object.entries(hands).flatMap(([playerId, cardIds]) =>
            cardIds.map((cardId) => ({ spot: `hand:${playerId}`, cardId }) as const)
        ),
        ...Object.entries(tableaus).flatMap(([playerId, cardIds]) =>
            cardIds.map((cardId) => ({ spot: `tableau:${playerId}`, cardId }) as const)
        )
    ]
}

export function keyOf({ spot, cardId }: LaidCard): string {
    return `${spot}:${cardId}`
}

function missingFrom(cards: readonly LaidCard[], others: readonly LaidCard[]): LaidCard[] {
    const held = new Set(others.map(keyOf))
    return cards.filter((card) => !held.has(keyOf(card)))
}

// The later order, with each card that leaves still beside the one it lay after.
function merged(from: readonly number[] = [], to: readonly number[]): number[] {
    const cardIds = [...to]
    from.forEach((cardId, index) => {
        if (cardIds.includes(cardId)) return
        cardIds.splice(index === 0 ? 0 : cardIds.indexOf(from[index - 1]) + 1, 0, cardId)
    })
    return cardIds
}

function mergedRows(
    from: CardsLaid['hands'],
    to: CardsLaid['hands']
): Record<string, readonly number[]> {
    return Object.fromEntries(
        Object.entries(to).map(([playerId, cardIds]) => [playerId, merged(from[playerId], cardIds)])
    )
}

export function cardChange(from: CardsLaid, to: CardsLaid): CardChange {
    const leaving = missingFrom(laidIn(from), laidIn(to))
    const bought = from.market.filter(({ card }) =>
        leaving.some(({ spot, cardId }) => spot === 'market' && cardId === card?.cardId)
    )
    const stillHeld = ({ row, column, card }: MarketPlace) =>
        !card && bought.some((place) => place.row === row && place.column === column)
    return {
        both: {
            market: [...to.market.filter((place) => !stillHeld(place)), ...bought],
            hands: mergedRows(from.hands, to.hands),
            tableaus: mergedRows(from.tableaus, to.tableaus)
        },
        leaving,
        coming: missingFrom(laidIn(to), laidIn(from))
    }
}

export function movesCards(from: HydratedPaxGameState, to: HydratedPaxGameState): boolean {
    const { leaving, coming } = cardChange(cardsLaid(from), cardsLaid(to))
    return leaving.length + coming.length > 0
}
