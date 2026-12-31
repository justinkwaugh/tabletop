import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { EndHand, HydratedEndHand, isEndHand } from '../actions/endHand.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'

export class EndingHandStateHandler implements MachineStateHandler<
    HydratedEndHand,
    HydratedViraGameState
> {
    isValidAction(action: HydratedAction): action is HydratedEndHand {
        return isEndHand(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        context.addSystemAction(EndHand, { revealsInfo: true })
    }

    onAction(
        _action: HydratedEndHand,
        context: MachineContext<HydratedViraGameState>
    ): MachineState {
        return context.gameState.isLastDeal() ? MachineState.EndOfGame : MachineState.Dealing
    }
}
