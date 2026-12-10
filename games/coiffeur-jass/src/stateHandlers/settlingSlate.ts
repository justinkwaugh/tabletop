import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { HydratedSettleSlate, isSettleSlate, SettleSlate } from '../actions/settleSlate.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCoiffeurJassGameState } from '../model/gameState.js'

export class SettlingSlateStateHandler implements MachineStateHandler<
    HydratedSettleSlate,
    HydratedCoiffeurJassGameState
> {
    isValidAction(action: HydratedAction): action is HydratedSettleSlate {
        return isSettleSlate(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedCoiffeurJassGameState>) {
        context.addSystemAction(SettleSlate)
    }

    onAction(): MachineState {
        return MachineState.EndOfGame
    }
}
