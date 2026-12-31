import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { HydratedTurnCards, isTurnCards, TurnCards } from '../actions/turnCards.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedViraGameState } from '../model/gameState.js'

// Turné, vingel, tringel: the game turns the top cards of the stock, then the declarer names trumps.
export class TurningStateHandler implements MachineStateHandler<
    HydratedTurnCards,
    HydratedViraGameState
> {
    isValidAction(action: HydratedAction): action is HydratedTurnCards {
        return isTurnCards(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedViraGameState>) {
        context.addSystemAction(TurnCards, { revealsInfo: true })
    }

    onAction(): MachineState {
        return MachineState.NamingTrump
    }
}
