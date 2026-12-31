import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

// The declarer gives up the contract without playing it out.
export type Surrender = Type.Static<typeof Surrender>
export const Surrender = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Surrender),
            playerId: Type.String()
        })
    ])
)

export const SurrenderValidator = Compile(Surrender)

export function isSurrender(action?: GameAction): action is Surrender {
    return action?.type === ActionType.Surrender
}

export class HydratedSurrender extends HydratableAction<typeof Surrender> implements Surrender {
    declare type: ActionType.Surrender
    declare playerId: string

    constructor(data: Surrender) {
        super(data, SurrenderValidator)
    }

    apply(state: HydratedViraGameState) {
        state.surrender(this.playerId)
    }
}
