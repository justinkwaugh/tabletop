import * as Type from 'typebox'
import { GameAction, assert } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import type { CultureTurn, HydratedZimbabweGameState } from '../model/gameState.js'

export const PlayerAction = Type.Omit(GameAction, ['playerId'])

export const RequirementChange = Type.Object({ from: Type.Integer(), to: Type.Integer() })

export function turnOf(state: HydratedZimbabweGameState, playerId: string): CultureTurn {
    assert(state.machineState === MachineState.ReligionAndCulture, 'Turns are not being taken')
    assert(state.turnPlayerId() === playerId, 'It is not your turn')
    return state.cultureTurn()
}

export function hasTurn(state: HydratedZimbabweGameState, playerId: string): boolean {
    return (
        state.machineState === MachineState.ReligionAndCulture && state.turnPlayerId() === playerId
    )
}
