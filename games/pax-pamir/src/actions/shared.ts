import * as Type from 'typebox'
import { GameAction, assert, type MachineContext } from '@tabletop/common'
import { rulesOf } from '../definition/gameConfig.js'
import { Affairs } from '../model/affairs.js'
import { Effects } from '../model/effects.js'
import type { HydratedPaxGameState } from '../model/gameState.js'

export const PlayerAction = Type.Omit(GameAction, ['playerId'])

export const EffectsMetadata = Type.Object({ effects: Effects })
export type EffectsMetadata = Type.Static<typeof EffectsMetadata>

export function assertNoProblem(problem: string | undefined): asserts problem is undefined {
    assert(problem === undefined, problem)
}

export function affairsOf(
    state: HydratedPaxGameState,
    context: MachineContext | undefined
): Affairs {
    return new Affairs(state, rulesOf(context?.gameConfig))
}
