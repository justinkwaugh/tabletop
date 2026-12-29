import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assertExists, GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { FactionId } from '../model/board.js'
import { CardId } from '../model/cards.js'
import { Power } from '../model/powers.js'
import { isTurnFaction } from './acting.js'
import { CarriedPlay, playCarried } from './carriedPlay.js'

export type TurnOverCardMetadata = Type.Static<typeof TurnOverCardMetadata>
export const TurnOverCardMetadata = Type.Object({ cardId: CardId })

// The Fool turns over the top card of the draw pile, which is then played as from the hand,
// royalty keeping its own suit.
export type TurnOverCard = Type.Static<typeof TurnOverCard>
export const TurnOverCard = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.TurnOverCard),
            playerId: Type.String(),
            factionId: FactionId,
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
    declare factionId: number
    declare revealsInfo: true
    declare metadata?: TurnOverCardMetadata
    declare play?: number
    declare wildPair?: number[]

    constructor(data: TurnOverCard) {
        super(data, TurnOverCardValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        if (!isTurnFaction(state, this.playerId, this.factionId)) return false
        return state.currentFrame()?.power === Power.Fool && state.drawableCount() > 0
    }

    apply(state: HydratedZarcanaGameState) {
        playCarried(state, this)
        if (!this.isValid(state)) throw Error('Invalid TurnOverCard action')
        const [cardId] = state.drawCards(1)
        assertExists(cardId, 'A card to turn over')
        state.turnOver(cardId)
        this.metadata = { cardId }
    }
}
