import type { HydratedAction } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedZimbabweGameState } from '../model/gameState.js'
import { ZimbabweStateHandler, type ZimbabweContext } from './handler.js'

export class FirstMonumentsStateHandler extends ZimbabweStateHandler {
    protected readonly accepts = [ActionType.PlaceFirstMonument]

    protected override available(playerId: string, state: HydratedZimbabweGameState) {
        const result: [ActionType, boolean][] = [
            [ActionType.PlaceFirstMonument, state.turnManager.currentTurn()?.playerId === playerId]
        ]
        return result
    }

    enter(context: ZimbabweContext) {
        const state = context.gameState
        const [nextPlayerId] = this.waitingPlayers(state)
        if (nextPlayerId === undefined) {
            state.activePlayerIds = []
            return
        }
        const turn =
            state.turnManager.currentTurn() ??
            state.turnManager.startTurn(nextPlayerId, state.actionCount)
        state.activePlayerIds = [turn.playerId]
    }

    onAction(_action: HydratedAction, context: ZimbabweContext): MachineState {
        return this.waitingPlayers(context.gameState).length === 0
            ? MachineState.Generosity
            : MachineState.FirstMonuments
    }

    private waitingPlayers(state: HydratedZimbabweGameState): string[] {
        return state.turnManager.turnOrder.filter(
            (playerId) => !state.monuments.some((monument) => monument.playerId === playerId)
        )
    }
}
