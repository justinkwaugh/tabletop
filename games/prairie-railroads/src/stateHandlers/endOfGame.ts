import {
    GameResult,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext,
    assert
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'

// The final payoff is paid: the most money wins, and players tied on the most share the win.
export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedPrairieGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedPrairieGameState>
    ): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedPrairieGameState>) {
        const state = context.gameState
        assert(
            state.cardInPlay === undefined && state.auction === undefined,
            'Nothing is left in play at the end of the game'
        )
        assert(
            state.railroads.every((railroad) => railroad.treasury === 0),
            'Treasuries are discarded at the final payoff'
        )
        const best = Math.max(...state.players.map((player) => player.cash))
        const winners = state.players
            .filter((player) => player.cash === best)
            .map((player) => player.playerId)
        state.winningPlayerIds = winners
        state.result = winners.length > 1 ? GameResult.Draw : GameResult.Win
        state.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedPrairieGameState>
    ): MachineState {
        throw Error('The game is over')
    }
}
