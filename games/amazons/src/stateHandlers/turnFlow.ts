import { assertExists, Color, GameResult, type GameConfig } from '@tabletop/common'
import { HydratedAmazonsGameState } from '../model/gameState.js'
import { MachineState } from '../definition/states.js'
import { endWhenSealedFromConfig } from '../definition/config.js'
import { EndReason, type GameEnding } from '../model/ending.js'

export function turnHolder(state: HydratedAmazonsGameState): string {
    const turn = state.turnManager.currentTurn()
    assertExists(turn, 'An amazon moves or shoots only during a turn')
    return turn.playerId
}

// The game ends when the player to move cannot move, or, if the game was set up to, once every
// region holds one side's amazons alone. Then the side to move wins only with more room than the
// other: with equal room, it runs out first.
function endingAfterTurn(
    state: HydratedAmazonsGameState,
    moverId: string,
    config: GameConfig
): GameEnding | undefined {
    const nextId = state.opponentOf(moverId)
    const territory = state.board.territory()
    const rooms = { white: territory[Color.White], black: territory[Color.Black] }
    if (!state.canMove(nextId)) {
        return { reason: EndReason.Blocked, winnerId: moverId, ...rooms }
    }
    if (endWhenSealedFromConfig(config) && territory.sealed) {
        const nextRoom = territory[state.colorOf(nextId)]
        const moverRoom = territory[state.colorOf(moverId)]
        return {
            reason: EndReason.Sealed,
            winnerId: nextRoom > moverRoom ? nextId : moverId,
            ...rooms
        }
    }
    return undefined
}

export function finishTurn(
    state: HydratedAmazonsGameState,
    moverId: string,
    config: GameConfig
): { next: MachineState; ending?: GameEnding } {
    state.turnManager.endTurn(state.actionCount)
    const ending = endingAfterTurn(state, moverId, config)
    if (ending !== undefined) {
        state.winningPlayerIds = [ending.winnerId]
        state.result = GameResult.Win
        return { next: MachineState.EndOfGame, ending }
    }
    state.turnManager.startNextTurn(state.actionCount)
    return { next: MachineState.MovingAmazon }
}
