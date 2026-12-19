import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { HydratedDealHand, DealHand, isDealHand } from '../actions/dealHand.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

export class DealingStateHandler implements MachineStateHandler<
    HydratedDealHand,
    HydratedDoppelkopfGameState
> {
    isValidAction(action: HydratedAction): action is HydratedDealHand {
        return isDealHand(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedDoppelkopfGameState>) {
        context.addSystemAction(DealHand, { revealsInfo: true })
    }

    onAction(
        _action: HydratedDealHand,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): MachineState {
        return context.gameState.dealAgain ? MachineState.Dealing : MachineState.Reserving
    }
}
