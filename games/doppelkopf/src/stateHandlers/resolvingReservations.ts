import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import {
    HydratedResolveReservations,
    isResolveReservations,
    ResolveReservations
} from '../actions/resolveReservations.js'
import { GameKind } from '../components/gameKinds.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

export class ResolvingReservationsStateHandler implements MachineStateHandler<
    HydratedResolveReservations,
    HydratedDoppelkopfGameState
> {
    isValidAction(action: HydratedAction): action is HydratedResolveReservations {
        return isResolveReservations(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    enter(context: MachineContext<HydratedDoppelkopfGameState>) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(ResolveReservations, { revealsInfo: true })
    }

    onAction(
        _action: HydratedResolveReservations,
        context: MachineContext<HydratedDoppelkopfGameState>
    ): MachineState {
        switch (context.gameState.contract?.kind) {
            case GameKind.NeuGeben:
                return MachineState.Dealing
            case GameKind.Armut:
                return MachineState.ArmutPassing
            default:
                return MachineState.Playing
        }
    }
}
