import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { EndHand, HydratedEndHand, isEndHand } from '../actions/endHand.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedCoiffeurJassGameState } from '../model/gameState.js'

export class EndingHandStateHandler implements MachineStateHandler<
    HydratedEndHand,
    HydratedCoiffeurJassGameState
> {
    isValidAction(action: HydratedAction): action is HydratedEndHand {
        return isEndHand(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedCoiffeurJassGameState>) {
        const revealsInfo = context.gameState.endHandCutsTie()
        context.addSystemAction(EndHand, revealsInfo ? { revealsInfo } : {})
    }

    onAction(
        _action: HydratedEndHand,
        context: MachineContext<HydratedCoiffeurJassGameState>
    ): MachineState {
        return context.gameState.isLastDeal() ? MachineState.SettlingSlate : MachineState.Dealing
    }
}
