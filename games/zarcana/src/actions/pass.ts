import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { isTurnPlayer } from './acting.js'

// The turn's option to do nothing.
export type Pass = Type.Static<typeof Pass>
export const Pass = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Pass),
            playerId: Type.String()
        })
    ])
)

export const PassValidator = Compile(Pass)

export function isPass(action?: GameAction): action is Pass {
    return action?.type === ActionType.Pass
}

export class HydratedPass extends HydratableAction<typeof Pass> implements Pass {
    declare type: ActionType.Pass
    declare playerId: string

    constructor(data: Pass) {
        super(data, PassValidator)
    }

    isValid(state: HydratedZarcanaGameState): boolean {
        return isTurnPlayer(state, this.playerId)
    }

    apply(state: HydratedZarcanaGameState) {
        if (!this.isValid(state)) throw Error('Invalid Pass action')
    }
}
