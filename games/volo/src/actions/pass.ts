import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext } from '@tabletop/common'
import { HydratedVoloGameState } from '../model/gameState.js'
import { ActionType } from '../definition/actions.js'

export type PassMetadata = Type.Static<typeof PassMetadata>
// `passedPlayerId` names a player whose turn this pass's end skipped, as they could not act.
export const PassMetadata = Type.Object({
    passedPlayerId: Type.Optional(Type.String())
})

// A pass the player chooses, allowed only when they have no flight and could add birds only to
// regions of their own. A player who cannot act at all passes without an action.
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

    apply(state: HydratedVoloGameState, _context?: MachineContext) {
        if (!this.isValid(state)) {
            throw Error('Invalid Pass action')
        }
        this.metadata = {}
    }

    isValid(state: HydratedVoloGameState): boolean {
        return state.canPass(this.playerId)
    }
}
