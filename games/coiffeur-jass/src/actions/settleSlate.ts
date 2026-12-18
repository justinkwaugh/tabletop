import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedCoiffeurJassGameState } from '../model/gameState.js'
import { TieCut } from '../model/cut.js'
import { RowSettlement } from '../model/settlement.js'

export type SlateResult = Type.Static<typeof SlateResult>
export const SlateResult = Type.Object({
    rows: Type.Array(RowSettlement),
    // The cards cut for the rows' ties, when any came down to a cut.
    cuts: Type.Optional(Type.Array(TieCut))
})

// After the last deal, each tied row of the score sheet pays its sticks and potatoes. A cut is drawn
// from the protected randomness, so nobody can work it out before the last cards are played.
export type SettleSlate = Type.Static<typeof SettleSlate>
export const SettleSlate = Type.Evaluate(
    Type.Intersect([
        GameAction,
        Type.Object({
            type: Type.Literal(ActionType.SettleSlate),
            metadata: Type.Optional(SlateResult)
        })
    ])
)

export const SettleSlateValidator = Compile(SettleSlate)

export function isSettleSlate(action?: GameAction): action is SettleSlate {
    return action?.type === ActionType.SettleSlate
}

export class HydratedSettleSlate
    extends HydratableAction<typeof SettleSlate>
    implements SettleSlate
{
    declare type: ActionType.SettleSlate
    declare metadata?: SlateResult

    constructor(data: SettleSlate) {
        super(data, SettleSlateValidator)
    }

    apply(state: HydratedCoiffeurJassGameState) {
        this.metadata = state.settleSlate(state.getProtectedPrng().random)
    }
}
