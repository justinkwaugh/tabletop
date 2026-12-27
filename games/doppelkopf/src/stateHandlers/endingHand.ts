import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { EndHand, HydratedEndHand, isEndHand } from '../actions/endHand.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

export class EndingHandStateHandler implements MachineStateHandler<
    HydratedEndHand,
    HydratedDoppelkopfGameState
> {
    isValidAction(action: HydratedAction): action is HydratedEndHand {
        return isEndHand(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedDoppelkopfGameState>) {
        context.addSystemAction(EndHand)
    }

    onAction(
        _action: HydratedEndHand,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): MachineState {
        return context.gameState.isLastDeal() ? MachineState.EndOfGame : MachineState.Dealing
    }
}
