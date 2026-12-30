import type { HydratedAction, MachineContext, MachineStateHandler } from '@tabletop/common'
import type { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import {
    afterNetworkAction,
    isNetworkAction,
    type NetworkAction,
    networkActions
} from './rodActions.js'

export class NetworkingStateHandler implements MachineStateHandler<
    NetworkAction,
    HydratedCannesGameState
> {
    isValidAction(
        action: HydratedAction,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): action is NetworkAction {
        const { playerId } = state.turnHolder()
        return action.playerId === playerId && isNetworkAction(action, state, playerId)
    }

    validActionsForPlayer(
        playerId: string,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): ActionType[] {
        return playerId === state.turnHolder().playerId ? networkActions(state, playerId) : []
    }

    enter({ gameState: state }: MachineContext<HydratedCannesGameState>) {
        state.activePlayerIds = [state.turnHolder().playerId]
    }

    onAction(
        action: NetworkAction,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): MachineState {
        return afterNetworkAction(action, state)
    }
}
