import {
    ActionSource,
    type HydratedAction,
    type MachineContext,
    type MachineStateHandler
} from '@tabletop/common'
import { type HydratedMoveShip, isMoveShip, MoveShip } from '../actions/moveShip.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'

export class MovingShipStateHandler implements MachineStateHandler<
    HydratedMoveShip,
    HydratedCannesGameState
> {
    isValidAction(
        action: HydratedAction,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): action is HydratedMoveShip {
        if (!isMoveShip(action)) return false
        const destinations = state.shipDestinations()
        if (action.source === ActionSource.System) return destinations.length === 1
        return (
            action.playerId === this.captain(state) &&
            destinations.some((party) => party.some(({ tile }) => tile.id === action.tileId))
        )
    }

    validActionsForPlayer(
        playerId: string,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): ActionType[] {
        return playerId === this.captain(state) ? [ActionType.MoveShip] : []
    }

    enter(context: MachineContext<HydratedCannesGameState>) {
        const state = context.gameState
        const destinations = state.shipDestinations()
        if (destinations.length === 1) {
            state.activePlayerIds = [state.turnHolder().playerId]
            context.addSystemAction(MoveShip, { tileId: destinations[0][0].tile.id })
        } else {
            state.activePlayerIds = [this.captain(state)]
        }
    }

    onAction(): MachineState {
        return MachineState.Producing
    }

    private captain(state: HydratedCannesGameState): string {
        return state.turnManager.nextPlayer(state.turnHolder().playerId)
    }
}
