import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { CardIdSchema } from '../components/cards.js'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export type ShowHandResult = Type.Static<typeof ShowHandResult>
export const ShowHandResult = Type.Object({
    declarerId: Type.String(),
    cardIds: Type.Array(CardIdSchema)
})

// An ouverte misär declarer's hand is laid face up.
export type ShowHand = Type.Static<typeof ShowHand>
export const ShowHand = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.ShowHand),
            revealsInfo: Type.Literal(true),
            metadata: Type.Optional(ShowHandResult)
        })
    ])
)

export const ShowHandValidator = Compile(ShowHand)

export function isShowHand(action?: GameAction): action is ShowHand {
    return action?.type === ActionType.ShowHand
}

export class HydratedShowHand extends HydratableAction<typeof ShowHand> implements ShowHand {
    declare type: ActionType.ShowHand
    declare revealsInfo: true
    declare metadata?: ShowHandResult

    constructor(data: ShowHand) {
        super(data, ShowHandValidator)
    }

    apply(state: HydratedViraGameState) {
        this.metadata = state.showDeclarerHand()
    }
}
