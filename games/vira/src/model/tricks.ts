import * as Type from 'typebox'
import { assert } from '@tabletop/common'
import { CardIdSchema, strength, suitOf, type Suit } from '../components/cards.js'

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

// Pagat: follow suit if able; otherwise trump or discard at will.
export function legalPlays(hand: readonly string[], plays: readonly TrickPlay[]): string[] {
    const led = plays[0]
    if (led === undefined) {
        return [...hand]
    }
    const ledSuit = suitOf(led.cardId)
    const following = hand.filter((cardId) => suitOf(cardId) === ledSuit)
    return following.length > 0 ? following : [...hand]
}

// The highest trump wins; without one, the highest card of the suit led.
export function trickWinner(plays: readonly TrickPlay[], trump: Suit | undefined): string {
    const [led] = plays
    assert(led !== undefined, 'A trick needs a card')
    const ledSuit = suitOf(led.cardId)
    const rank = (cardId: string) => {
        const suit = suitOf(cardId)
        if (suit === trump) {
            return 100 + strength(cardId)
        }
        return suit === ledSuit ? strength(cardId) : 0
    }
    const winner = plays.reduce((best, play) =>
        rank(play.cardId) > rank(best.cardId) ? play : best
    )
    return winner.playerId
}
