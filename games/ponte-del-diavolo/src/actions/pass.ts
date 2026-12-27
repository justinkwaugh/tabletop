import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedPonteGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'
import { TurnOutcome } from './turnOutcome.js'

export type PassMetadata = Type.Static<typeof PassMetadata>
export const PassMetadata = Type.Object({ ...TurnOutcome })

// A player who can no longer place two tiles may pass rather than build a bridge.
export type Pass = Type.Static<typeof Pass>
export const Pass = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.Pass),
            playerId: Type.String(),
            metadata: Type.Optional(PassMetadata)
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
    declare metadata?: PassMetadata

    constructor(data: Pass) {
        super(data, PassValidator)
    }

    apply(state: HydratedPonteGameState, _context?: MachineContext) {
        if (state.canPlaceTwo(this.playerId)) {
            throw Error('Invalid Pass action: two tiles still fit')
        }
        this.metadata = {}
    }
}
