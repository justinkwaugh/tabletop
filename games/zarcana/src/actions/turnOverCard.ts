import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { CardId } from '../model/cards.js'
import { Power } from '../model/powers.js'
import { isTurnPlayer } from './acting.js'
import { CarriedPlay, playCarried } from './carriedPlay.js'

export type TurnOverCardMetadata = Type.Static<typeof TurnOverCardMetadata>
export const TurnOverCardMetadata = Type.Object({
    cardId: CardId,
    // It gave the turn under way and cannot be used again in it, so it is passed over.
    barred: Type.Optional(Type.Literal(true))
})

// The Fool turns over the top card of the draw pile, which is then played as from the hand,
// royalty keeping its own suit.
export type TurnOverCard = Type.Static<typeof TurnOverCard>
export const TurnOverCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.TurnOverCard),
            playerId: Type.String(),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(TurnOverCardMetadata)
        }),
        CarriedPlay
    ])
)

export const TurnOverCardValidator = Compile(TurnOverCard)

export function isTurnOverCard(action?: GameAction): action is TurnOverCard {
    return action?.type === ActionType.TurnOverCard
}

export class HydratedTurnOverCard
    extends HydratableAction<typeof TurnOverCard>
    implements TurnOverCard
{
    declare type: ActionType.TurnOverCard
    declare playerId: string
    declare revealsInfo: true
    declare metadata?: TurnOverCardMetadata
    declare play?: number
    declare wildPair?: number[]

    constructor(data: TurnOverCard) {
        super(data, TurnOverCardValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnPlayer(state, this.playerId)) return false
        return state.currentFrame()?.power === Power.Fool && state.drawableCount() > 0
    }

    apply(state: HydratedZarcanaGameState) {
        playCarried(state, this)
        if (!this.isValid(state)) throw Error('Invalid TurnOverCard action')
        const [cardId] = state.drawCards(1)
        assertExists(cardId, 'A card to turn over')
        state.turnOver(cardId)
        this.metadata = { cardId, ...(state.isBarred(cardId) ? { barred: true } : {}) }
    }
}
