import {
    type HydratedAction,
    type MachineStateHandler,
    GameResult,
    MachineContext
} from '@tabletop/common'
import { HydratedBridgesGameState } from '../model/gameState.js'
import { decideWinners } from '../model/winners.js'

// Terminal state
export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedBridgesGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedBridgesGameState>
    ): boolean {
        return false
    }
    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedBridgesGameState>
    ): string[] {
        return []
    }
    enter(context: MachineContext<HydratedBridgesGameState>): void {
        const gameState = context.gameState
        const { playerIds } = decideWinners(gameState)
        gameState.result = playerIds.length > 1 ? GameResult.Draw : GameResult.Win
        gameState.winningPlayerIds = playerIds
        gameState.activePlayerIds = []
    }
    onAction(_action: unknown, _context: MachineContext<HydratedBridgesGameState>): string {
        throw Error('No actions are valid at the end of the game')
    }
}
