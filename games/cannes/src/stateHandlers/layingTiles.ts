import type { HydratedAction, MachineContext, MachineStateHandler } from '@tabletop/common'
import { type HydratedLayTile, isLayTile } from '../actions/layTile.js'
import { type HydratedStoreTile, isStoreTile } from '../actions/storeTile.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCannesGameState } from '../model/gameState.js'
import {
    afterNetworkAction,
    isNetworkAction,
    type NetworkAction,
    networkActions
} from './rodActions.js'
import { finishTurn } from './turnFlow.js'

type LayingAction = HydratedLayTile | HydratedStoreTile | NetworkAction

// A player who lays one tile, or one more for each real estate agent, may see to their network;
// laying another ends the turn.
export class LayingTilesStateHandler implements MachineStateHandler<
    LayingAction,
    HydratedCannesGameState
> {
    isValidAction(
        action: HydratedAction,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): action is LayingAction {
        const { playerId } = state.turnHolder()
        if (action.playerId !== playerId) return false
        if (isLayTile(action)) {
            return state.canLayTile(playerId, action.tileId, action.hex, action.turns)
        }
        if (isStoreTile(action)) return state.canStoreTile(playerId, action.tileId)
        return state.mayLeaveTiles(playerId) && isNetworkAction(action, state, playerId)
    }

    validActionsForPlayer(
        playerId: string,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): ActionType[] {
        if (playerId !== state.turnHolder().playerId) return []
        const actions: ActionType[] = []
        if (state.hasTileToLay(playerId)) actions.push(ActionType.LayTile)
        const hand = state.getPlayerState(playerId).knownHand()
        if (hand.some((tileId) => state.canStoreTile(playerId, tileId))) {
            actions.push(ActionType.StoreTile)
        }
        if (state.mayLeaveTiles(playerId)) actions.push(...networkActions(state, playerId))
        return actions
    }

    enter({ gameState: state }: MachineContext<HydratedCannesGameState>) {
        state.activePlayerIds = [state.turnHolder().playerId]
    }

    onAction(
        action: LayingAction,
        { gameState: state }: MachineContext<HydratedCannesGameState>
    ): MachineState {
        if (!isLayTile(action) && !isStoreTile(action)) return afterNetworkAction(action, state)
        const { playerId } = state.turnHolder()
        if (state.turn.tiles > state.tilesBeforeNetwork(playerId)) return finishTurn(state)
        const more =
            state.turn.tiles < state.tilesThisTurn(playerId) && state.hasTileToLay(playerId)
        return more ? MachineState.LayingTiles : MachineState.Networking
    }
}
