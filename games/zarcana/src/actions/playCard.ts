import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { CardId } from '../model/cards.js'
import { isTurnPlayer } from './acting.js'

// A card from the hand to the discard pile; any of the player's pyramids may use its power.
export type PlayCard = Type.Static<typeof PlayCard>
export const PlayCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.PlayCard),
            playerId: Type.String(),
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
    declare cardId: number

    constructor(data: PlayCard) {
        super(data, PlayCardValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        return canPlayFromHand(state, this.playerId, this.cardId)
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid PlayCard action')
        playFromHand(state, this.playerId, this.cardId)
    }
}

export function canPlayFromHand(
    state: HydratedZarcanaGameState,
    playerId: string,
    cardId: number
): boolean {
    if (!isTurnPlayer(state, playerId)) return false
    if (state.isBarred(cardId)) return false
    const faction = state.factionOf(playerId)
    return state.hasPyramids(faction.id) && faction.holds(cardId)
}

export function playFromHand(state: HydratedZarcanaGameState, playerId: string, cardId: number) {
    state.factionOf(playerId).takeFromHand([cardId])
    state.discard.push(cardId)
    state.pushCard(cardId)
}
