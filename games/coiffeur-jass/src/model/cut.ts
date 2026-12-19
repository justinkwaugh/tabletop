import * as Type from 'typebox'
import { assert, shuffle, type RandomFunction } from '@tabletop/common'
import { CardIdSchema, Deck, Direction, strength } from '../components/cards.js'
import { ContractSchema } from '../components/contracts.js'

// A tie is broken as at the table: each tied player cuts a card from a shuffled pack, and the
// higher rank (A K O U 10 9 8 7 6, suits equal) ranks higher. Players who cut the same rank cut
// again, from the rest of the pack, until their ranks differ (user ruling).

export type CutCard = Type.Static<typeof CutCard>
export const CutCard = Type.Object({
    playerId: Type.String(),
    cardId: CardIdSchema
})

// The cuts that broke a row's tie: the first by every tied player, then each re-cut in turn.
export type TieCut = Type.Static<typeof TieCut>
export const TieCut = Type.Object({
    contract: ContractSchema,
    rounds: Type.Array(Type.Array(CutCard))
})

// Deals `count` cards from the top of the pack.
export type DrawCards = (count: number) => string[]

// A pack shuffled from `random` when first cut, and shuffled afresh should re-cuts run it short.
// Nothing is drawn from `random` until a card is cut.
export function cutPack(random: RandomFunction): DrawCards {
    let pack: string[] = []
    return (count) => {
        if (pack.length < count) {
            pack = Deck.map((card) => card.id)
            shuffle(pack, random)
        }
        return pack.splice(0, count)
    }
}

export function cutRank(cardId: string): number {
    return strength(cardId, Direction.Obenabe)
}

// The players from the highest cut to the lowest, and every round of cards cut.
export function cutFor(
    playerIds: readonly string[],
    draw: DrawCards
): { order: string[]; rounds: CutCard[][] } {
    const rounds: CutCard[][] = []
    const resolve = (ids: readonly string[]): string[] => {
        if (ids.length < 2) {
            return [...ids]
        }
        const cards = draw(ids.length)
        assert(cards.length === ids.length, 'The pack holds a card for each player who cuts')
        const round = ids.map((playerId, index) => ({ playerId, cardId: cards[index] ?? '' }))
        rounds.push(round)
        const ranks = [...new Set(round.map((cut) => cutRank(cut.cardId)))].toSorted(
            (a, b) => b - a
        )
        return ranks.flatMap((rank) =>
            resolve(round.filter((cut) => cutRank(cut.cardId) === rank).map((cut) => cut.playerId))
        )
    }
    return { order: resolve(playerIds), rounds }
}
