import { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'

// Once every tile is laid or the last cigar placed, the turn under way is the last.
export function finishTurn(state: HydratedCannesGameState): MachineState {
    const last = state.endsThisTurn()
    state.discardPile.add(state.turnHolder().giveUpHand())
    state.turnManager.endTurn(state.actionCount)
    if (last) {
        state.declareResult()
        return MachineState.EndOfGame
    }
    state.turnManager.startNextTurn(state.actionCount)
    state.turn = { tiles: 0, rods: 0, supplied: [] }
    return MachineState.DrawingTiles
}
