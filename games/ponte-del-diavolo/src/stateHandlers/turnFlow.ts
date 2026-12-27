import { assertExists } from '@tabletop/common'
import { HydratedPonteGameState } from '../model/gameState.js'
import { MachineState } from '../definition/states.js'
import { DARK } from '../model/tile.js'

export function turnHolder(state: HydratedPonteGameState): string {
    const turn = state.turnManager.currentTurn()
    assertExists(turn, 'Tiles, bridges, passes and swaps happen only during a turn')
    return turn.playerId
}

export type TurnEnd = { next: MachineState; passedPlayerIds: string[] }

// Ends the mover's turn and starts the next one. Light passing, by choice or for want of a move,
// leaves dark one last turn; dark passing, or dark's last turn, ends the game. A player with no
// move at all passes at once, and the pass is returned for the action's record.
export function finishTurn(
    state: HydratedPonteGameState,
    moverId: string,
    passedByChoice: boolean
): TurnEnd {
    state.turnManager.endTurn(state.actionCount)
    const passedPlayerIds: string[] = []
    const passes = (playerId: string): boolean => {
        if (state.colorOf(playerId) === DARK) return true
        state.lightPassed = true
        return false
    }
    if (passedByChoice ? passes(moverId) : state.lightPassed && state.colorOf(moverId) === DARK) {
        return { next: MachineState.EndOfGame, passedPlayerIds }
    }
    let next = state.otherPlayer(moverId)
    while (!state.canMove(next)) {
        passedPlayerIds.push(next)
        if (passes(next)) return { next: MachineState.EndOfGame, passedPlayerIds }
        next = state.otherPlayer(next)
    }
    state.turnManager.startTurn(next, state.actionCount)
    return { next: MachineState.Building, passedPlayerIds }
}
