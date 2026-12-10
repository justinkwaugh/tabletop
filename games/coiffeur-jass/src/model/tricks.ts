import * as Type from 'typebox'
import { assert } from '@tabletop/common'
import {
    CardIdSchema,
    isPuur,
    isTrump,
    strength,
    suitOf,
    trumpOf,
    type Suit,
    type TrickRule
} from '../components/cards.js'

export type TrickPlay = Type.Static<typeof TrickPlay>
export const TrickPlay = Type.Object({
    playerId: Type.String(),
    cardId: CardIdSchema
})

export type Trick = Type.Static<typeof Trick>
export const Trick = Type.Object({
    leaderId: Type.String(),
    plays: Type.Array(TrickPlay)
})

export type CompletedTrick = Type.Static<typeof CompletedTrick>
export const CompletedTrick = Type.Object({
    plays: Type.Array(TrickPlay),
    winnerId: Type.String()
})

export const TricksPerHand = 12

export function legalPlays(
    hand: readonly string[],
    plays: readonly TrickPlay[],
    rule: TrickRule
): string[] {
    const led = plays[0]
    if (led === undefined) {
        return [...hand]
    }
    const ledSuit = suitOf(led.cardId)
    const follows = (cardId: string) => suitOf(cardId) === ledSuit
    const canFollow = hand.some(follows)
    const trump = trumpOf(rule)
    if (trump === undefined) {
        return canFollow ? hand.filter(follows) : [...hand]
    }
    if (ledSuit === trump) {
        // Pagat: the Puur is never forced.
        const forced = hand.some((cardId) => follows(cardId) && !isPuur(cardId, rule))
        return forced ? hand.filter(follows) : [...hand]
    }
    // Pagat: a player may trump instead of following, but never undertrump the trick unless they
    // hold nothing but trumps.
    const highestTrump = highestTrumpIn(plays, trump)
    const allowedTrump = (cardId: string) =>
        isTrump(cardId, rule) && strength(cardId, rule) > highestTrump
    const onlyTrumps = hand.every((cardId) => isTrump(cardId, rule))
    if (onlyTrumps) {
        return [...hand]
    }
    if (canFollow) {
        return hand.filter((cardId) => follows(cardId) || allowedTrump(cardId))
    }
    return hand.filter((cardId) => !isTrump(cardId, rule) || allowedTrump(cardId))
}

function highestTrumpIn(plays: readonly TrickPlay[], trump: Suit): number {
    return Math.max(
        0,
        ...plays
            .filter((play) => isTrump(play.cardId, trump))
            .map((play) => strength(play.cardId, trump))
    )
}

export function trickWinner(plays: readonly TrickPlay[], rule: TrickRule): string {
    const [led, ...rest] = plays
    assert(led !== undefined, 'An empty trick has no winner')
    const ledSuit = suitOf(led.cardId)
    let winner = led
    for (const play of rest) {
        if (beats(play.cardId, winner.cardId, ledSuit, rule)) {
            winner = play
        }
    }
    return winner.playerId
}

function beats(challenger: string, best: string, ledSuit: Suit, rule: TrickRule): boolean {
    if (isTrump(challenger, rule)) {
        return !isTrump(best, rule) || strength(challenger, rule) > strength(best, rule)
    }
    if (isTrump(best, rule)) {
        return false
    }
    return suitOf(challenger) === ledSuit && strength(challenger, rule) > strength(best, rule)
}
