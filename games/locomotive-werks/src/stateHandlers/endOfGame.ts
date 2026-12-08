import {
    GameResult,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedLwGameState } from '../model/gameState.js'
import { OrderTie, tieAt } from '../actions/payTaxes.js'

// A place in the final standings. Tied players share a place, and the place after them counts
// them all; `tie` joins a run of players on the same cash.
export type Standing = {
    playerId: string
    cash: number
    place: number
    winner: boolean
    tie: OrderTie
}

// The final standings: most cash first, tied players in seat order, the winners as the game named
// them.
export function finalStandings(state: HydratedLwGameState): Standing[] {
    const ranked = state.players.toSorted((a, b) => b.cash - a.cash)
    return ranked.map((player, index) => ({
        playerId: player.playerId,
        cash: player.cash,
        place: 1 + ranked.filter((other) => other.cash > player.cash).length,
        winner: state.winningPlayerIds.includes(player.playerId),
        tie: tieAt(ranked, index)
    }))
}

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedLwGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedLwGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedLwGameState>
    ): ActionType[] {
        return []
    }

    // The richest player wins; tied players win together.
    enter(context: MachineContext<HydratedLwGameState>) {
        const state = context.gameState
        const best = state.richest()
        const winners = state.players
            .filter((player) => player.cash === best)
            .map((player) => player.playerId)
        state.winningPlayerIds = winners
        state.result = winners.length > 1 ? GameResult.Draw : GameResult.Win
        state.activePlayerIds = []
    }

    onAction(_action: HydratedAction, _context: MachineContext<HydratedLwGameState>): MachineState {
        throw Error('The game is over')
    }
}
