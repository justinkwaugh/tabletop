import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { drawsLeft, HydratedDrawCards, isDrawCards } from '../actions/drawCards.js'
import { HydratedEndTurn, isEndTurn } from '../actions/endTurn.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarcanaGameState } from '../model/gameState.js'
import { afterOption, turnHolder } from './flow.js'

type DrawingAction = HydratedDrawCards | HydratedEndTurn

// After a card drawn, as the turn's option or by the High Priestess, with more that may be
// drawn: another card, or no more. Nothing else may be done once drawing has begun.
export class DrawingStateHandler implements MachineStateHandler<
    DrawingAction,
    HydratedZarcanaGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarcanaGameState>
    ): action is DrawingAction {
        return isDrawCards(action) || isEndTurn(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarcanaGameState>
    ): ActionType[] {
        const { gameState: state } = context
        if (turnHolder(state) !== playerId) return []
        const actions: ActionType[] = []
        if (drawsLeft(state, state.turnFaction().id) > 0) actions.push(ActionType.DrawCards)
        actions.push(ActionType.EndTurn)
        return actions
    }

    enter(context: MachineContext<HydratedZarcanaGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    // Drawing goes on while another card may be drawn (flow.ts).
    onAction(
        _action: DrawingAction,
        context: MachineContext<HydratedZarcanaGameState>
    ): MachineState {
        return afterOption(context.gameState, context)
    }
}
