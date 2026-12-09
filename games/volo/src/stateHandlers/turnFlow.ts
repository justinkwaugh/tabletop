import { assertExists } from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { EndReason, HydratedVoloGameState } from '../model/gameState.js'

export function turnHolder(state: HydratedVoloGameState): string {
    const turn = state.turnManager.currentTurn()
    assertExists(turn, 'Birds are added, flown or cleared only during a turn')
    return turn.playerId
}

// After a move, the mover wins at once with one flock; otherwise an opponent left in two or more
// regions has them cleared before the turn ends.
export function afterMove(
    state: HydratedVoloGameState,
    mover: string
): { next: MachineState; passedPlayerId?: string } {
    if (state.hasOneFlock(mover)) {
        state.turnManager.endTurn(state.actionCount)
        state.declareWinner(mover, EndReason.Flock)
        return { next: MachineState.EndOfGame }
    }
    if (state.opponentRegions(mover).length > 1) {
        return { next: MachineState.ClearingRegions }
    }
    return finishTurn(state, mover, false)
}

// Ends the mover's turn. The opponent plays next, or passes when they cannot act; two passes in a
// row, forced or chosen, end the game in a draw.
export function finishTurn(
    state: HydratedVoloGameState,
    mover: string,
    moverPassed: boolean
): { next: MachineState; passedPlayerId?: string } {
    state.turnManager.endTurn(state.actionCount)
    const opponent = state.opponentOf(mover)
    if (moverPassed && state.passedLastTurn) {
        state.declareDraw()
        return { next: MachineState.EndOfGame }
    }
    if (state.canAct(opponent)) {
        state.passedLastTurn = moverPassed
        state.turnManager.startTurn(opponent, state.actionCount)
        return { next: MachineState.TakingTurn }
    }
    if (moverPassed || !state.canAct(mover)) {
        state.declareDraw()
        return { next: MachineState.EndOfGame, passedPlayerId: opponent }
    }
    state.passedLastTurn = true
    state.turnManager.startTurn(mover, state.actionCount)
    return { next: MachineState.TakingTurn, passedPlayerId: opponent }
}
