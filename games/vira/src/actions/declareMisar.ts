import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

// The declarer of a gask 0 to 4 bid plain plays to lose every trick instead of naming trumps.
export type DeclareMisar = Type.Static<typeof DeclareMisar>
export const DeclareMisar = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DeclareMisar),
            playerId: Type.String()
        })
    ])
)

export const DeclareMisarValidator = Compile(DeclareMisar)

export function isDeclareMisar(action?: GameAction): action is DeclareMisar {
    return action?.type === ActionType.DeclareMisar
}

export class HydratedDeclareMisar
    extends HydratableAction<typeof DeclareMisar>
    implements DeclareMisar
{
    declare type: ActionType.DeclareMisar
    declare playerId: string

    constructor(data: DeclareMisar) {
        super(data, DeclareMisarValidator)
    }

    apply(state: HydratedViraGameState) {
        state.declareMisar(this.playerId)
    }
}
