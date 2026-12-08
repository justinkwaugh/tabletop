import * as Type from 'typebox'
import { cardPoints, PointsToWin } from '../components/cards.js'
import type { ContractDefinition } from '../components/contracts.js'

export type PointGameResult = {
    declarerPoints: number
    made: boolean
    scoreChanges: Record<string, number>
}

export const ScoreChanges = Type.Record(Type.String(), Type.Integer())

// Kontra on the game (per defender in negative games), and the bonuses' net worth to declarer's
// side from each defender. A Valat replaces the game.
export type GameAdjustments = {
    readonly multiplier?: (defenderId: string) => number
    readonly bonusPoints?: number
    readonly replaceGame?: boolean
}

// Each defender pays the game's value, or is paid it; declarer's side shares the other end, so a
// lone declarer receives or pays it three times over.
export function scorePointGame(
    definition: ContractDefinition,
    declarerSide: readonly string[],
    defenders: readonly string[],
    declarerSideCards: readonly string[],
    adjustments: GameAdjustments = {}
): PointGameResult {
    const declarerPoints = cardPoints(declarerSideCards)
    const made = declarerPoints >= PointsToWin
    return {
        declarerPoints,
        made,
        scoreChanges: settle(definition, declarerSide, defenders, made, adjustments)
    }
}

export type TrickGameResult = {
    made: boolean
    scoreChanges: Record<string, number>
}

// Negative games: a lone declarer must take exactly the contract's number of tricks.
export function scoreTrickGame(
    definition: ContractDefinition,
    declarerId: string,
    defenders: readonly string[],
    declarerTricks: number,
    adjustments: GameAdjustments = {}
): TrickGameResult {
    const made = declarerTricks === definition.tricksToTake
    return {
        made,
        scoreChanges: settle(definition, [declarerId], defenders, made, adjustments)
    }
}

function settle(
    definition: ContractDefinition,
    declarerSide: readonly string[],
    defenders: readonly string[],
    made: boolean,
    adjustments: GameAdjustments
): Record<string, number> {
    const value = made ? definition.win : -definition.loss
    return settleAmounts(
        declarerSide,
        defenders,
        (defenderId) =>
            (adjustments.replaceGame ? 0 : value * (adjustments.multiplier?.(defenderId) ?? 1)) +
            (adjustments.bonusPoints ?? 0)
    )
}

// Each defender pays declarer's side `amount(defender)`; declarer's side shares the takings.
export function settleAmounts(
    declarerSide: readonly string[],
    defenders: readonly string[],
    amount: (defenderId: string) => number
): Record<string, number> {
    const scoreChanges: Record<string, number> = {}
    let total = 0
    for (const playerId of defenders) {
        scoreChanges[playerId] = -amount(playerId)
        total += amount(playerId)
    }
    for (const playerId of declarerSide) {
        scoreChanges[playerId] = total / declarerSide.length
    }
    return scoreChanges
}

// Declarer pays `value` (the game, and any bird named with the bid) to each defender without
// playing.
export function scoreGivenUp(
    value: number,
    declarerId: string,
    defenders: readonly string[]
): Record<string, number> {
    const scoreChanges: Record<string, number> = {
        [declarerId]: -value * defenders.length
    }
    for (const playerId of defenders) {
        scoreChanges[playerId] = value
    }
    return scoreChanges
}

export type TrischakenPile = {
    playerId: string
    cardIds: readonly string[]
    tricks: number
}

export type TrischakenResult = {
    points: Record<string, number>
    scoreChanges: Record<string, number>
}

// Why one Trischaken player pays another: one of the two highest paying one of the two lowest,
// 36 or more card points, or a player without a trick being paid.
export enum TrischakenPaymentReason {
    Highest = 'highest',
    Over36 = 'over36',
    NoTrick = 'noTrick'
}

export type TrischakenPayment = {
    readonly reason: TrischakenPaymentReason
    readonly from: string
    readonly to: string
    readonly amount: number
}

// Trischaken, each for themselves: the two with the most card points pay one each to the two with
// the fewest; anyone with 36 or more pays two to each other player; anyone without a trick is paid
// two by each other player. The payments add up. When the second and third highest totals tie,
// nobody can say who the two highest are, so that payment is skipped. `seats` gives the order.
export function trischakenPayments(
    seats: readonly string[],
    points: Readonly<Record<string, number>>,
    tricks: Readonly<Record<string, number>>,
    unit: number
): TrischakenPayment[] {
    const payments: TrischakenPayment[] = []
    const pay = (reason: TrischakenPaymentReason, from: string, to: string, amount: number) =>
        payments.push({ reason, from, to, amount: amount * unit })
    const ranked = [...seats].sort((a, b) => points[b] - points[a])
    const half = ranked.length / 2
    const highest = ranked.slice(0, half)
    const lowest = ranked.slice(half)
    if (points[highest[half - 1]] > points[lowest[0]]) {
        highest.forEach((playerId, index) =>
            pay(TrischakenPaymentReason.Highest, playerId, lowest[index], 1)
        )
    }
    for (const playerId of seats) {
        const others = seats.filter((other) => other !== playerId)
        if (points[playerId] >= PointsToWin) {
            others.forEach((other) => pay(TrischakenPaymentReason.Over36, playerId, other, 2))
        }
        if (tricks[playerId] === 0) {
            others.forEach((other) => pay(TrischakenPaymentReason.NoTrick, other, playerId, 2))
        }
    }
    return payments
}

export function scoreTrischaken(
    definition: ContractDefinition,
    piles: readonly TrischakenPile[]
): TrischakenResult {
    const seats = piles.map((pile) => pile.playerId)
    const points = Object.fromEntries(
        piles.map((pile) => [pile.playerId, cardPoints(pile.cardIds)])
    )
    const tricks = Object.fromEntries(piles.map((pile) => [pile.playerId, pile.tricks]))
    const scoreChanges = Object.fromEntries(seats.map((playerId) => [playerId, 0]))
    for (const payment of trischakenPayments(seats, points, tricks, definition.win)) {
        scoreChanges[payment.from] -= payment.amount
        scoreChanges[payment.to] += payment.amount
    }
    return { points, scoreChanges }
}
