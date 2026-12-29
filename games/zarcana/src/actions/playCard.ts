import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { CardId } from '../model/cards.js'
import { isTurnFaction } from './acting.js'

// A card from the hand to the discard pile; any of the player's pyramids may use its power.
// Royalty played so is wild.
export type PlayCard = Type.Static<typeof PlayCard>
export const PlayCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlayCard),
            playerId: Type.String(),
            factionId: FactionId,
            cardId: CardId
        })
    ])
)

export const PlayCardValidator = Compile(PlayCard)

export function isPlayCard(action?: GameAction): action is PlayCard {
    return action?.type === ActionType.PlayCard
}

export class HydratedPlayCard extends HydratableAction<typeof PlayCard> implements PlayCard {
    declare type: ActionType.PlayCard
    declare playerId: string
    declare factionId: number
    declare cardId: number

    constructor(data: PlayCard) {
        super(data, PlayCardValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        return canPlayFromHand(state, this.playerId, this.factionId, this.cardId)
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid PlayCard action')
        playFromHand(state, this.factionId, this.cardId)
    }
}

export function canPlayFromHand(
    state: HydratedZarcanaGameState,
    playerId: string,
    factionId: number,
    cardId: number
): boolean {
    if (!isTurnFaction(state, playerId, factionId)) return false
    if (state.isBarred(cardId)) return false
    return state.hasPyramids(factionId) && state.faction(factionId).holds(cardId)
}

export function playFromHand(state: HydratedZarcanaGameState, factionId: number, cardId: number) {
    state.faction(factionId).takeFromHand([cardId])
    state.discard.push(cardId)
    state.pushCard(cardId, { wildRoyalty: true })
}
