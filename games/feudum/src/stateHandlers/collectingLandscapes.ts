import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import {
    isCollectLandscapes,
    serfsAsked,
    type HydratedCollectLandscapes
} from '../actions/collectLandscapes.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { stateAfterLandscapes } from './replenishing.js'

/** R-4.3.4, R-4.12.3 Every serf with a filled landscape asked at once; each answers when it likes. */
export class CollectingLandscapesStateHandler implements MachineStateHandler<
    HydratedCollectLandscapes,
    HydratedFeudumGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedFeudumGameState>
    ): action is HydratedCollectLandscapes {
        return isCollectLandscapes(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedFeudumGameState>
    ): ActionType[] {
        return serfsAsked(context.gameState).includes(playerId)
            ? [ActionType.CollectLandscapes]
            : []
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
        state.activePlayerIds = serfsAsked(state)
    }

    /** R-4.12.3 The serfs still to answer; after the last, the dawn goes on. */
    onAction(
        _action: HydratedCollectLandscapes,
        context: MachineContext<HydratedFeudumGameState>
    ): MachineState {
        return context.gameState.flow.landscapes
            ? MachineState.CollectingLandscapes
            : stateAfterLandscapes(context)
    }
}
