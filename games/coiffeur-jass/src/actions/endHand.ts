import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, type Prng } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { HandResult, type HydratedCoiffeurJassGameState } from '../model/gameState.js'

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

    apply(state: HydratedCoiffeurJassGameState) {
        // A tie cut at random reads the protected randomness; any other hand leaves it alone.
        let prng: Prng | undefined
        this.metadata = state.endHand(() => (prng ??= state.getProtectedPrng()).random())
    }
}
