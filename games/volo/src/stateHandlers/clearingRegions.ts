import {
    assertExists,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { MachineState } from '../definition/states.js'
import { ActionType } from '../definition/actions.js'
import { HydratedKeepRegion, isKeepRegion } from '../actions/keepRegion.js'
import { EndReason, HydratedVoloGameState } from '../model/gameState.js'
import { finishTurn, turnHolder } from './turnFlow.js'

// The mover's move left the opponent's birds in two or more regions: the mover keeps one.
export class ClearingRegionsStateHandler implements MachineStateHandler<
    HydratedKeepRegion,
    HydratedVoloGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedVoloGameState>
    ): action is HydratedKeepRegion {
        return isKeepRegion(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedVoloGameState>
    ): ActionType[] {
        return turnHolder(context.gameState) === playerId ? [ActionType.KeepRegion] : []
    }

    enter(context: MachineContext<HydratedVoloGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        action: HydratedKeepRegion,
        context: MachineContext<HydratedVoloGameState>
    ): MachineState {
        const { gameState } = context
        const mover = turnHolder(gameState)
        const metadata = action.metadata
        assertExists(metadata, 'A kept region records the birds cleared')
        const opponent = gameState.opponentOf(mover)
        if (gameState.hasOneFlock(opponent)) {
            gameState.turnManager.endTurn(gameState.actionCount)
            gameState.declareWinner(opponent, EndReason.OpponentFlock)
            return MachineState.EndOfGame
        }
        const { next, passedPlayerId } = finishTurn(gameState, mover, false)
        if (passedPlayerId !== undefined) metadata.passedPlayerId = passedPlayerId
        return next
    }
}
