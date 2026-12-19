import * as Type from 'typebox'
import { assertExists } from '@tabletop/common'
import { CardIdSchema, MatchPoints } from '../components/cards.js'

// What the declarer's hand did, which decides what is written in their cell and whether the Match
// row pays.
export enum HandOutcome {
    Made = 'made',
    // Pagat: every trick, which writes 257.
    Match = 'match',
    // Pagat: no trick, which writes 0.
    NoTricks = 'noTricks'
}

export const HandOutcomeSchema = Type.Enum(HandOutcome)

export type Pile = {
    readonly playerId: string
    readonly tricks: number
    readonly points: number
    // The cards in the player's tricks that are worth points, kept for the hand's breakdown.
    readonly pointCards: readonly string[]
    readonly lastTrick: boolean
}

export type PlayerHandScore = Type.Static<typeof PlayerHandScore>
export const PlayerHandScore = Type.Object({
    playerId: Type.String(),
    tricks: Type.Integer({ minimum: 0 }),
    points: Type.Integer({ minimum: 0 }),
    pointCards: Type.Array(CardIdSchema),
    lastTrick: Type.Boolean(),
    sticks: Type.Integer({ minimum: 0 }),
    potatoes: Type.Integer({ minimum: 0 })
})

export type HandScore = {
    readonly outcome: HandOutcome
    // The number written in the declarer's cell.
    readonly written: number
    readonly players: PlayerHandScore[]
}

type Award = { readonly sticks: number; readonly potatoes: number }

const Nothing: Award = { sticks: 0, potatoes: 0 }
const TwoSticks: Award = { sticks: 2, potatoes: 0 }
const TwoPotatoes: Award = { sticks: 0, potatoes: 2 }
const OneStick: Award = { sticks: 1, potatoes: 0 }
const OnePotato: Award = { sticks: 0, potatoes: 1 }

export function scoreHand(
    piles: readonly Pile[],
    declarerId: string,
    tricksPerHand: number
): HandScore {
    const declarer = piles.find((pile) => pile.playerId === declarerId)
    assertExists(declarer, 'The declarer has a pile')
    if (declarer.tricks === tricksPerHand) {
        return award(HandOutcome.Match, MatchPoints, piles, declarerId, TwoSticks, OnePotato)
    }
    if (declarer.tricks === 0) {
        return award(HandOutcome.NoTricks, 0, piles, declarerId, TwoPotatoes, OneStick)
    }
    return award(HandOutcome.Made, declarer.points, piles, declarerId, Nothing, Nothing)
}

function award(
    outcome: HandOutcome,
    written: number,
    piles: readonly Pile[],
    declarerId: string,
    declarer: Award,
    others: Award
): HandScore {
    return {
        outcome,
        written,
        players: piles.map((pile) => ({
            playerId: pile.playerId,
            tricks: pile.tricks,
            points: pile.points,
            pointCards: [...pile.pointCards],
            lastTrick: pile.lastTrick,
            ...(pile.playerId === declarerId ? declarer : others)
        }))
    }
}
