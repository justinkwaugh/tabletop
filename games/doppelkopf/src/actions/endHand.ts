import { GameAction, HydratableAction } from '@tabletop/common'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { ActionType } from '../definition/actions.js'
import { HandResult, type HydratedDoppelkopfGameState } from '../model/gameState.js'

export type EndHand = Type.Static<typeof EndHand>
export const EndHand = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.EndHand),
            metadata: Type.Optional(HandResult)
        })
    ])
)

export const EndHandValidator = Compile(EndHand)

export function isEndHand(action?: GameAction): action is EndHand {
    return action?.type === ActionType.EndHand
}

export class HydratedEndHand extends HydratableAction<typeof EndHand> implements EndHand {
    declare type: ActionType.EndHand
    declare metadata?: HandResult

    constructor(data: EndHand) {
        super(data, EndHandValidator)
    }

    apply(state: HydratedDoppelkopfGameState) {
        this.metadata = state.endHand()
    }
}
