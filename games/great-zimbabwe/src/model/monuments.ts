import { GodId, OBATALA_MONUMENTS } from '../components/gods.js'
import type { CellId } from '../components/map.js'
import { SpecialistId } from '../components/specialists.js'
import { Board } from './board.js'
import { MainAction, type HydratedZimbabweGameState } from './gameState.js'

export function monumentsAllowed(state: HydratedZimbabweGameState, playerId: string): number {
    return state.adores(playerId, GodId.Obatala) ? OBATALA_MONUMENTS : 1
}

export function nomadsActive(state: HydratedZimbabweGameState): boolean {
    return state.turn?.specialistsUsed.includes(SpecialistId.Nomads) ?? false
}

// Oya's player may build one monument after raising, which ends the raising.
export function rebirthOpen(state: HydratedZimbabweGameState, playerId: string): boolean {
    const turn = state.turn
    return (
        turn !== undefined &&
        state.turnPlayerId() === playerId &&
        state.adores(playerId, GodId.Oya) &&
        turn.mainAction === MainAction.Raise &&
        turn.monumentsRaised.length > 0 &&
        turn.monumentsBuilt.length === 0
    )
}

export function turnBuildBlock(
    state: HydratedZimbabweGameState,
    playerId: string
): string | undefined {
    const turn = state.turn
    if (!turn || state.turnPlayerId() !== playerId) return 'It is not your turn'
    if (rebirthOpen(state, playerId)) return undefined
    if (turn.mainAction !== undefined && turn.mainAction !== MainAction.Monument) {
        return 'You have taken another action this turn'
    }
    if (turn.monumentsBuilt.length >= monumentsAllowed(state, playerId)) {
        return 'You have built your monument this turn'
    }
    return undefined
}

export function buildBlock(state: HydratedZimbabweGameState, playerId: string): string | undefined {
    return (
        turnBuildBlock(state, playerId) ??
        (monumentSites(state).length === 0 ? 'No square is free for a monument' : undefined)
    )
}

// New monuments keep a square's distance from every other monument, unless the Nomads are paid.
export function monumentSites(
    state: HydratedZimbabweGameState,
    board: Board = new Board(state)
): CellId[] {
    const crowded = new Set<CellId>()
    if (!nomadsActive(state)) {
        for (const monument of state.monuments) {
            for (const square of board.neighbours(monument.cell)) crowded.add(square.cell)
        }
    }
    return board.emptyLandCells().filter((cell) => !crowded.has(cell))
}
