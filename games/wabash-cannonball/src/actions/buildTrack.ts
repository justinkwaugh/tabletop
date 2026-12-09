import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    GameAction,
    HydratableAction,
    MachineContext,
    assert,
    assertExists
} from '@tabletop/common'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import { buildChoices, buildCost, buildRefusal } from '../model/expansion.js'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { railroadIncome } from '../model/network.js'

export type BuildTrackMetadata = Type.Static<typeof BuildTrackMetadata>
export const BuildTrackMetadata = Type.Object({
    railroadId: Type.Enum(RailroadId),
    cost: Type.Integer(),
    incomeGain: Type.Integer(),
    incomeAfter: Type.Integer()
})

export type BuildTrack = Type.Static<typeof BuildTrack>
export const BuildTrack = Type.Evaluate(
    Type.Intersect([
        Type.Omit(GameAction, ['playerId']),
        Type.Object({
            type: Type.Literal(ActionType.BuildTrack),
            playerId: Type.String(),
            metadata: Type.Optional(BuildTrackMetadata),
            hexId: Type.String()
        })
    ])
)

export const BuildTrackValidator = Compile(BuildTrack)

export function isBuildTrack(action?: GameAction): action is BuildTrack {
    return action?.type === ActionType.BuildTrack
}

export class HydratedBuildTrack extends HydratableAction<typeof BuildTrack> implements BuildTrack {
    declare type: ActionType.BuildTrack
    declare playerId: string
    declare metadata?: BuildTrackMetadata
    declare hexId: string

    constructor(data: BuildTrack) {
        super(data, BuildTrackValidator)
    }

    // Expansion: one track per action, paid from the treasury, its income added at once
    // (rulings: one track per action).
    apply(state: HydratedWabashGameState, _context?: MachineContext) {
        assert(state.isExpanding(this.playerId), 'It is not your Expansion')
        const expansion = state.expansion
        assertExists(expansion, 'No Expansion is in progress')
        const railroadId = expansion.railroadId
        const refusal = buildRefusal(state, railroadId, this.hexId, expansion.built.length)
        if (refusal !== undefined) throw new Error(refusal)
        const cost = buildCost(state, railroadId, this.hexId)
        const incomeBefore = railroadIncome(state, railroadId)
        const railroad = state.railroad(railroadId)
        railroad.track.push(this.hexId)
        railroad.treasury -= cost
        expansion.built.push(this.hexId)
        const incomeAfter = railroadIncome(state, railroadId)
        this.metadata = { railroadId, cost, incomeGain: incomeAfter - incomeBefore, incomeAfter }
    }

    static canBuild(state: HydratedWabashGameState, playerId: string): boolean {
        const expansion = state.expansion
        return (
            expansion !== undefined &&
            state.isExpanding(playerId) &&
            buildChoices(state, expansion.railroadId, expansion.built.length).length > 0
        )
    }
}
