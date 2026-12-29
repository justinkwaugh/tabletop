import * as Type from 'typebox'
import type { GameAction } from '@tabletop/common'
import { carriedPlayFields, carriesPlay } from '@tabletop/card-territory'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { CardId } from '../model/cards.js'
import { canDiscardForWild, discardForWild, WildPair } from './discardForWild.js'
import { canPlayFromHand, playFromHand } from './playCard.js'

// The card played from the hand, or the pair discarded for a wild power, may ride on the first use
// of the power, its skip, or the Fool's first turn-over (@tabletop/card-territory's
// carriedPlayFields): the action is taken as if the cards had left the hand just before it.
export const CarriedPlay = Type.Object({
    ...carriedPlayFields(CardId),
    wildPair: Type.Optional(WildPair)
})

export type PlayCarrier = GameAction & {
    playerId: string
    factionId: number
    play?: number
    wildPair?: number[]
}

export function carriesWildPair<A extends GameAction>(
    action: A
): action is A & { wildPair: number[] } {
    return 'wildPair' in action && Array.isArray(action.wildPair)
}

export function carriesFromHand(action: GameAction): boolean {
    return carriesPlay(action) || carriesWildPair(action)
}

export function canPlayCarried(state: HydratedZarcanaGameState, action: PlayCarrier): boolean {
    const { playerId, factionId, play, wildPair } = action
    if (play !== undefined && wildPair !== undefined) return false
    if (wildPair !== undefined) return canDiscardForWild(state, playerId, factionId, wildPair)
    return play !== undefined && canPlayFromHand(state, playerId, factionId, play)
}

// Takes the cards an action carries from the hand, before the action's own step.
export function playCarried(state: HydratedZarcanaGameState, action: PlayCarrier) {
    if (!carriesFromHand(action)) return
    if (!canPlayCarried(state, action)) throw Error('Invalid carried play')
    if (action.wildPair !== undefined) discardForWild(state, action.factionId, action.wildPair)
    else if (action.play !== undefined) playFromHand(state, action.factionId, action.play)
}
