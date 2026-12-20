import { assertExists } from '@tabletop/common'
import * as Type from 'typebox'

export enum Suit {
    Acorns = 'acorns',
    Shields = 'shields',
    Roses = 'roses',
    Bells = 'bells'
}

export const SuitSchema = Type.Enum(Suit)

export const Suits: readonly Suit[] = [Suit.Acorns, Suit.Shields, Suit.Roses, Suit.Bells]

// The two ways a trick is played without a trump: high cards win (Obenabe) or low cards win
// (Undenufe).
export enum Direction {
    Obenabe = 'obenabe',
    Undenufe = 'undenufe'
}

export const DirectionSchema = Type.Enum(Direction)

// What decides a trick: a trump suit, or a direction without trumps.
export type TrickRule = Suit | Direction
export const TrickRuleSchema = Type.Union([SuitSchema, DirectionSchema])

export function trumpOf(rule: TrickRule): Suit | undefined {
    return isDirection(rule) ? undefined : rule
}

export function isDirection(rule: TrickRule): rule is Direction {
    return rule === Direction.Obenabe || rule === Direction.Undenufe
}

export function otherDirection(direction: Direction): Direction {
    return direction === Direction.Obenabe ? Direction.Undenufe : Direction.Obenabe
}

export enum Rank {
    Ace = 'A',
    King = 'K',
    Ober = 'O',
    Under = 'U',
    Banner = '10',
    Nine = '9',
    Eight = '8',
    Seven = '7',
    Six = '6'
}

const PlainOrder: readonly Rank[] = [
    Rank.Ace,
    Rank.King,
    Rank.Ober,
    Rank.Under,
    Rank.Banner,
    Rank.Nine,
    Rank.Eight,
    Rank.Seven,
    Rank.Six
]

const UndenufeOrder: readonly Rank[] = PlainOrder.toReversed()

const TrumpOrder: readonly Rank[] = [
    Rank.Under,
    Rank.Nine,
    Rank.Ace,
    Rank.King,
    Rank.Ober,
    Rank.Banner,
    Rank.Eight,
    Rank.Seven,
    Rank.Six
]

const PlainPoints: Readonly<Record<Rank, number>> = {
    [Rank.Ace]: 11,
    [Rank.King]: 4,
    [Rank.Ober]: 3,
    [Rank.Under]: 2,
    [Rank.Banner]: 10,
    [Rank.Nine]: 0,
    [Rank.Eight]: 0,
    [Rank.Seven]: 0,
    [Rank.Six]: 0
}

const TrumpPoints: Readonly<Record<Rank, number>> = {
    ...PlainPoints,
    [Rank.Under]: 20,
    [Rank.Nine]: 14
}

// Pagat: in Obenabe and Undenufe the 8s count 8 each, so the hand is still worth 157.
const NoTrumpEightPoints = 8

export const LastTrickPoints = 5
export const HandPoints = 157
// Pagat: a declarer who takes every trick writes 257, the hand's 157 and 100 more.
export const MatchPoints = 257

export type Card = {
    readonly id: string
    readonly suit: Suit
    readonly rank: Rank
}

export const CardIdSchema = Type.String({
    pattern: '^(acorns|shields|roses|bells)-(A|K|O|U|10|9|8|7|6)$',
    default: 'acorns-A'
})

export function cardId(suit: Suit, rank: Rank): string {
    return `${suit}-${rank}`
}

export const Deck: readonly Card[] = Suits.flatMap((suit) =>
    PlainOrder.map((rank) => ({ id: cardId(suit, rank), suit, rank }))
)

const CardsById: ReadonlyMap<string, Card> = new Map(Deck.map((card) => [card.id, card]))

export function card(id: string): Card {
    const found = CardsById.get(id)
    assertExists(found, `No card ${id}`)
    return found
}

export function suitOf(id: string): Suit {
    return card(id).suit
}

export function isTrump(id: string, rule: TrickRule): boolean {
    return suitOf(id) === trumpOf(rule)
}

export function isPuur(id: string, rule: TrickRule): boolean {
    return isTrump(id, rule) && card(id).rank === Rank.Under
}

// Higher beats lower within a suit; trumps rank in their own order, and Undenufe turns each suit
// upside down.
export function strength(id: string, rule: TrickRule): number {
    const { rank } = card(id)
    const order = rankOrder(id, rule)
    return order.length - order.indexOf(rank)
}

function rankOrder(id: string, rule: TrickRule): readonly Rank[] {
    if (isTrump(id, rule)) {
        return TrumpOrder
    }
    return rule === Direction.Undenufe ? UndenufeOrder : PlainOrder
}

// A contract without trumps counts the same in both directions (Pagat), so points depend only on
// the trump suit.
export function cardPoints(id: string, trump: Suit | undefined): number {
    const { rank } = card(id)
    if (trump === undefined) {
        return rank === Rank.Eight ? NoTrumpEightPoints : PlainPoints[rank]
    }
    return suitOf(id) === trump ? TrumpPoints[rank] : PlainPoints[rank]
}

export function pointsOf(ids: readonly string[], trump: Suit | undefined): number {
    return ids.reduce((sum, id) => sum + cardPoints(id, trump), 0)
}
