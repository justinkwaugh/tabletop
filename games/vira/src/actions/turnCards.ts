import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { CardIdSchema } from '../components/cards.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export type TurnedCards = Type.Static<typeof TurnedCards>
export const TurnedCards = Type.Object({
    cardIds: Type.Array(CardIdSchema)
})

// Turné, vingel, tringel: the game turns the top cards of the stock face up for everyone; the
// declarer names trumps among their suits.
export type TurnCards = Type.Static<typeof TurnCards>
export const TurnCards = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.TurnCards),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(TurnedCards)
        })
    ])
)

export const TurnCardsValidator = Compile(TurnCards)

export function isTurnCards(action?: GameAction): action is TurnCards {
    return action?.type === ActionType.TurnCards
}

export class HydratedTurnCards extends HydratableAction<typeof TurnCards> implements TurnCards {
    declare type: ActionType.TurnCards
    declare revealsInfo: true
    declare metadata?: TurnedCards

    constructor(data: TurnCards) {
        super(data, TurnCardsValidator)
    }

    apply(state: HydratedViraGameState) {
        this.metadata = { cardIds: state.turnCards() }
    }
}
