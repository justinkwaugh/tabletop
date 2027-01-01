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
import { seatsStoringSulfur } from '../model/sulfurToStore.js'
import { stateAfterLandscapes } from './replenishing.js'

const askedNow = (state: HydratedFeudumGameState): string[] =>
    state.flow.landscapes ? serfsAsked(state) : seatsStoringSulfur(state)

type CollectingAction = HydratedCollectLandscapes | HydratedStoreSulfur

/**
 * R-4.3.4, R-4.12.3 Every serf with a filled landscape asked at once; each answers when it likes.
 * R-4.10-H2 The rulers they paid in sulfur are asked once every serf has answered, at once too.
 */
export class CollectingLandscapesStateHandler implements MachineStateHandler<
    CollectingAction,
    HydratedFeudumGameState
> {
    isValidAction(
        action: HydratedAction,
        { gameState }: MachineContext<HydratedFeudumGameState>
    ): action is CollectingAction {
        return gameState.flow.landscapes ? isCollectLandscapes(action) : isStoreSulfur(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedFeudumGameState>
    ): ActionType[] {
        const state = context.gameState
        if (!askedNow(state).includes(playerId)) {
            return []
        }
        return [state.flow.landscapes ? ActionType.CollectLandscapes : ActionType.StoreSulfur]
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
        state.activePlayerIds = askedNow(state)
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
