import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import {
    isCollectLandscapes,
    serfsAsked,
    type HydratedCollectLandscapes
} from '../actions/collectLandscapes.js'
import { isStoreSulfur, type HydratedStoreSulfur } from '../actions/storeSulfur.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { seatsStoringSulfur, sulfurToStore } from '../model/sulfurToStore.js'
import { stateAfterLandscapes } from './replenishing.js'

type CollectingAction = HydratedCollectLandscapes | HydratedStoreSulfur

/**
 * R-4.3.4, R-4.12.3 Every serf with a filled landscape asked at once; each answers when it likes.
 * R-4.10-H2 A ruler paid in sulfur is asked beside them, before or after it answers as a serf.
 */
export class CollectingLandscapesStateHandler implements MachineStateHandler<
    CollectingAction,
    HydratedFeudumGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedFeudumGameState>
    ): action is CollectingAction {
        return isCollectLandscapes(action) || isStoreSulfur(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedFeudumGameState>
    ): ActionType[] {
        const state = context.gameState
        return [
            ...(sulfurToStore(state, playerId) > 0 ? [ActionType.StoreSulfur] : []),
            ...(serfsAsked(state).includes(playerId) ? [ActionType.CollectLandscapes] : [])
        ]
    }

    /**
     * R-4.12.3, R-4.10-H4 No turn opens, and the seats answer in any order. R-4.12-H1 Where they
     * are asked is kept after the dawn or a Collect, not after an Action in between; a stored
     * game's open turn already holds it.
     */
    enter(context: MachineContext<HydratedFeudumGameState>) {
        const state = context.gameState
        const { landscapes } = state.flow
        if (landscapes && landscapes.askedAt === undefined && !state.turnManager.currentTurn()) {
            landscapes.askedAt = state.actionCount
        }
        const asked = [...serfsAsked(state), ...seatsStoringSulfur(state)]
        state.activePlayerIds = state.turnManager.turnOrder.filter((seat) => asked.includes(seat))
    }

    /** R-4.12.3, R-4.10-H2 Once every serf and every ruler asked has answered, the dawn goes on. */
    onAction(
        _action: CollectingAction,
        context: MachineContext<HydratedFeudumGameState>
    ): MachineState {
        const { gameState } = context
        return gameState.flow.landscapes || seatsStoringSulfur(gameState).length > 0
            ? MachineState.CollectingLandscapes
            : stateAfterLandscapes(context)
    }
}
