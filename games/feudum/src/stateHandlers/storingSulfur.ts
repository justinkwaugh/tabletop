import type { HydratedAction, MachineContext, MachineStateHandler } from '@tabletop/common'
import { isStoreSulfur, type HydratedStoreSulfur } from '../actions/storeSulfur.js'
import { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { seatsStoringSulfur, sulfurToStore } from '../model/sulfurToStore.js'
import { stateAfterCardStep } from './cardTurns.js'

type FeudumStateHandler = MachineStateHandler<HydratedAction, HydratedFeudumGameState>

/** R-4.10-H2 A card step brought sulfur: each seat says where its own goes, then the card goes on. */
export class StoringSulfurStateHandler implements MachineStateHandler<
    HydratedStoreSulfur,
    HydratedFeudumGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedFeudumGameState>
    ): action is HydratedStoreSulfur {
        return isStoreSulfur(action)
    }

    validActionsForPlayer(
        playerId: string,
        { gameState }: MachineContext<HydratedFeudumGameState>
    ): ActionType[] {
        return sulfurToStore(gameState, playerId) > 0 ? [ActionType.StoreSulfur] : []
    }

    enter({ gameState }: MachineContext<HydratedFeudumGameState>) {
        gameState.activePlayerIds = seatsStoringSulfur(gameState)
    }

    onAction(
        _action: HydratedStoreSulfur,
        context: MachineContext<HydratedFeudumGameState>
    ): MachineState {
        return stateAfterCardStep(context)
    }
}

/**
 * R-4.10-H2 A seat with sulfur to store does that before anything else it may do here; play stays,
 * and the other seats play on.
 */
export function withSulfurStoredFirst(handler: FeudumStateHandler): FeudumStateHandler {
    const storing = ({ gameState }: MachineContext<HydratedFeudumGameState>, playerId?: string) =>
        playerId !== undefined && sulfurToStore(gameState, playerId) > 0
    return {
        isValidAction: (action, context) =>
            storing(context, action.playerId)
                ? isStoreSulfur(action)
                : handler.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) =>
            storing(context, playerId)
                ? [ActionType.StoreSulfur]
                : handler.validActionsForPlayer(playerId, context),
        enter: (context) => handler.enter(context),
        onAction: (action, context) =>
            isStoreSulfur(action)
                ? context.gameState.machineState
                : handler.onAction(action, context)
    }
}
