import { Tiebreak } from '../definition/tiebreak.js'
import type { HydratedBridgesGameState } from './gameState.js'

export enum WinDecider {
    Masters = 'masters',
    Students = 'students',
    NextTurn = 'nextTurn',
    Villages = 'villages'
}

export type Winners = { playerIds: string[]; decidedBy: WinDecider }

function highest(playerIds: string[], value: (playerId: string) => number): string[] {
    const best = Math.max(...playerIds.map(value))
    return playerIds.filter((playerId) => value(playerId) === best)
}

export function decideWinners(state: HydratedBridgesGameState): Winners {
    const { board, turnManager } = state
    const byMasters = highest(
        state.players.map(({ playerId }) => playerId),
        (playerId) => state.getPlayerState(playerId).score
    )
    if (byMasters.length === 1) {
        return { playerIds: byMasters, decidedBy: WinDecider.Masters }
    }
    if (state.tiebreak !== Tiebreak.Students) {
        return {
            playerIds: highest(byMasters, (playerId) =>
                board.numVillagesOccupiedByPlayer(playerId)
            ),
            decidedBy: WinDecider.Villages
        }
    }
    const byStudents = highest(byMasters, (playerId) => board.numStudentsForPlayer(playerId))
    if (byStudents.length === 1) {
        return { playerIds: byStudents, decidedBy: WinDecider.Students }
    }
    const next = turnManager.nextPlayer(turnManager.lastPlayer(), (playerId) =>
        byStudents.includes(playerId)
    )
    return { playerIds: [next], decidedBy: WinDecider.NextTurn }
}
