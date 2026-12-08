import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { GameAction, HydratableAction, MachineContext, assert } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { RailroadId } from '../maps/types.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'

export type DelegateBuild = Type.Static<typeof DelegateBuild>
export const DelegateBuild = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.DelegateBuild),
            playerId: Type.String(),
            railroadId: Type.Enum(RailroadId),
            builderId: Type.String()
        })
    ])
)

export const DelegateBuildValidator = Compile(DelegateBuild)

export function isDelegateBuild(action?: GameAction): action is DelegateBuild {
    return action?.type === ActionType.DelegateBuild
}

// A player who controls no railroad able to build picks one that can, and which of its
// controllers builds with it.
export class HydratedDelegateBuild
    extends HydratableAction<typeof DelegateBuild>
    implements DelegateBuild
{
    declare type: ActionType.DelegateBuild
    declare playerId: string
    declare railroadId: RailroadId
    declare builderId: string

    constructor(data: DelegateBuild) {
        super(data, DelegateBuildValidator)
    }

    apply(state: HydratedPrairieGameState, _context?: MachineContext) {
        assert(
            HydratedDelegateBuild.canDelegate(state, this.playerId),
            'You must build with a railroad you control'
        )
        assert(
            state.canBuild(this.railroadId, state.buildsSingleOnly()),
            `${this.railroadId} cannot build`
        )
        assert(
            state.controls(this.railroadId, this.builderId),
            'Only a controlling shareholder can build'
        )
        state.delegation = { railroadId: this.railroadId, builderId: this.builderId }
    }

    static canDelegate(state: HydratedPrairieGameState, playerId: string): boolean {
        if (
            state.delegation !== undefined ||
            !state.isReadyToBuild() ||
            state.turnPlayerId() !== playerId
        ) {
            return false
        }
        const singleOnly = state.buildsSingleOnly()
        return (
            state.ownBuildableRailroads(playerId, singleOnly).length === 0 &&
            state.buildableRailroads(singleOnly).length > 0
        )
    }
}
