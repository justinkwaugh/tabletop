import {
    assertExists,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedAddBird, isAddBird } from '../actions/addBird.js'
import { HydratedFly, isFly } from '../actions/fly.js'
import { HydratedPass, isPass } from '../actions/pass.js'
import { HydratedVoloGameState } from '../model/gameState.js'
import { afterMove, finishTurn, turnHolder } from './turnFlow.js'

type TakingTurnAction = HydratedAddBird | HydratedFly | HydratedPass

export class TakingTurnStateHandler implements MachineStateHandler<
    TakingTurnAction,
    HydratedVoloGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedVoloGameState>
    ): action is TakingTurnAction {
        return isAddBird(action) || isFly(action) || isPass(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedVoloGameState>
    ): ActionType[] {
        const { gameState } = context
        if (turnHolder(gameState) !== playerId) return []
        return [
            ...(gameState.placementsFor(playerId).length > 0 ? [ActionType.AddBird] : []),
            ...(gameState.hasFlight(playerId) ? [ActionType.Fly] : []),
            ...(gameState.canPass(playerId) ? [ActionType.Pass] : [])
        ]
    }

    enter(context: MachineContext<HydratedVoloGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        action: TakingTurnAction,
        context: MachineContext<HydratedVoloGameState>
    ): MachineState {
        const { gameState } = context
        const mover = turnHolder(gameState)
        const metadata = action.metadata
        assertExists(metadata, 'An action records what it did')
        const { next, passedPlayerId } = isPass(action)
            ? finishTurn(gameState, mover, true)
            : afterMove(gameState, mover)
        if (passedPlayerId !== undefined) metadata.passedPlayerId = passedPlayerId
        return next
    }
}
