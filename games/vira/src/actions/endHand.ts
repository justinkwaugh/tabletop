import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { HandResult, type HydratedViraGameState } from '../model/gameState.js'

// The hand is paid for, and the unused stock shown.
export type EndHand = Type.Static<typeof EndHand>
export const EndHand = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.EndHand),
            revealsInfo: Type.Literal(true),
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
    declare revealsInfo: true
    declare metadata?: HandResult

    constructor(data: EndHand) {
        super(data, EndHandValidator)
    }

    apply(state: HydratedViraGameState) {
        this.metadata = state.endHand()
    }
}
