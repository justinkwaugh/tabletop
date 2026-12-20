import { ESHU_RANGE, GodId } from '../components/gods.js'
import { TRANSPORT_RANGE } from '../components/setup.js'
import { MachineState } from '../definition/states.js'
import { Board } from './board.js'
import type { HydratedZimbabweGameState } from './gameState.js'
import { Transport } from './transport.js'

// A god that changes how everything on the map travels does so during its player's turn, and
// only then.
function turnGod(state: HydratedZimbabweGameState, godId: GodId): boolean {
    const playerId = state.turnPlayerId()
    return (
        state.machineState === MachineState.ReligionAndCulture &&
        playerId !== undefined &&
        state.adores(playerId, godId)
    )
}

export function transportRange(state: HydratedZimbabweGameState): number {
    return turnGod(state, GodId.Eshu) ? ESHU_RANGE : TRANSPORT_RANGE
}

// Simbi's player crosses craftsmen and resources that touch along a side as a single step.
export function flowsLikeWater(state: HydratedZimbabweGameState): boolean {
    return turnGod(state, GodId.Simbi)
}

export type Table = {
    board: Board
    transport: Transport
    range: number
}

function tableWith(state: HydratedZimbabweGameState, flowing: boolean, range: number): Table {
    const board = new Board(state)
    const monumentCells = state.monuments.map((monument) => monument.cell)
    return { board, transport: new Transport(board, monumentCells, flowing), range }
}

export function tableOf(state: HydratedZimbabweGameState): Table {
    return tableWith(state, flowsLikeWater(state), transportRange(state))
}

// The map as it travels on that player's own turn of Religion and Culture, whoever plays now.
export function tableOnTurnOf(state: HydratedZimbabweGameState, playerId: string): Table {
    return tableWith(
        state,
        state.adores(playerId, GodId.Simbi),
        state.adores(playerId, GodId.Eshu) ? ESHU_RANGE : TRANSPORT_RANGE
    )
}

// The map as it travels with no god of travel: what Eshu or Simbi adds shows against it.
export function plainTable(state: HydratedZimbabweGameState): Table {
    return tableWith(state, false, TRANSPORT_RANGE)
}

export function travelGod(state: HydratedZimbabweGameState): GodId | undefined {
    return [GodId.Eshu, GodId.Simbi].find((godId) => turnGod(state, godId))
}
