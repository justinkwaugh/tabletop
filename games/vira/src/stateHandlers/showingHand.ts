import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { HydratedShowHand, isShowHand, ShowHand } from '../actions/showHand.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'
import { afterShowingHand } from './transitions.js'

export class ShowingHandStateHandler implements MachineStateHandler<
    HydratedShowHand,
    HydratedViraGameState
> {
    isValidAction(action: HydratedAction): action is HydratedShowHand {
        return isShowHand(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        context.addSystemAction(ShowHand, { revealsInfo: true })
    }

    onAction(
        _action: HydratedShowHand,
        context: MachineContext<HydratedViraGameState>
    ): MachineState {
        return afterShowingHand(context.gameState)
    }
}
