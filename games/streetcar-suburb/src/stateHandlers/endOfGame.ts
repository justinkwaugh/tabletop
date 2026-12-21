import {
    type HydratedAction,
    type MachineStateHandler,
    GameResult,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedStreetcarGameState } from '../model/gameState.js'

export class EndOfGameStateHandler implements MachineStateHandler<
    HydratedAction,
    HydratedStreetcarGameState
> {
    isValidAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedStreetcarGameState>
    ): _action is HydratedAction {
        return false
    }

    validActionsForPlayer(
        _playerId: string,
        _context: MachineContext<HydratedStreetcarGameState>
    ): ActionType[] {
        return []
    }

    // The highest total wins, then the most points in one colour; past that it is a draw.
    enter(context: MachineContext<HydratedStreetcarGameState>) {
        const { gameState } = context
        const leaders = gameState.leaders()
        gameState.result = leaders.length === 1 ? GameResult.Win : GameResult.Draw
        gameState.winningPlayerIds = leaders
        gameState.activePlayerIds = []
    }

    onAction(
        _action: HydratedAction,
        _context: MachineContext<HydratedStreetcarGameState>
    ): MachineState {
        throw Error('No actions valid in EndOfGame state')
    }
}
