import { type HydratedAction, type MachineStateHandler, MachineContext } from '@tabletop/common'
import { HydratedDrawCard, isDrawCard } from '../actions/drawCard.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { HydratedZarkCityGameState } from '../model/gameState.js'
import { turnHolder } from './flow.js'

type DrawingAction = HydratedDrawCard

// Every turn begins with a card drawn.
export class DrawingStateHandler implements MachineStateHandler<
    DrawingAction,
    HydratedZarkCityGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): action is DrawingAction {
        return isDrawCard(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedZarkCityGameState>
    ): ActionType[] {
        const { gameState: state } = context
        if (turnHolder(state) !== playerId) return []
        return [ActionType.DrawCard]
    }

    enter(context: MachineContext<HydratedZarkCityGameState>) {
        context.gameState.activePlayerIds = [turnHolder(context.gameState)]
    }

    onAction(
        _action: DrawingAction,
        _context: MachineContext<HydratedZarkCityGameState>
    ): MachineState {
        return MachineState.ChoosingOption
    }
}
