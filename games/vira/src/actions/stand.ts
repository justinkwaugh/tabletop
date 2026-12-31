import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import type { HydratedViraGameState } from '../model/gameState.js'

// After exchanging, the declarer plays the contract rather than surrender or exchange again.
export type Stand = Type.Static<typeof Stand>
export const Stand = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Stand),
            playerId: Type.String()
        })
    ])
)

export const StandValidator = Compile(Stand)

export function isStand(action?: GameAction): action is Stand {
    return action?.type === ActionType.Stand
}

export class HydratedStand extends HydratableAction<typeof Stand> implements Stand {
    declare type: ActionType.Stand
    declare playerId: string

    constructor(data: Stand) {
        super(data, StandValidator)
    }

    apply(_state: HydratedViraGameState) {}
}
