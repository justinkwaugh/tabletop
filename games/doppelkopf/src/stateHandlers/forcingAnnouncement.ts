import {
    ActionSource,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import {
    ForceAnnouncement,
    HydratedForceAnnouncement,
    isForceAnnouncement
} from '../actions/forceAnnouncement.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'

export class ForcingAnnouncementStateHandler implements MachineStateHandler<
    HydratedForceAnnouncement,
    HydratedDoppelkopfGameState
> {
    isValidAction(action: HydratedAction): action is HydratedForceAnnouncement {
        return isForceAnnouncement(action) && action.source === ActionSource.System
    }

    validActionsForPlayer(): ActionType[] {
        return []
    }

    // It always reveals something: at least that the winner's side had already announced.
    enter(context: MachineContext<HydratedDoppelkopfGameState>) {
        context.gameState.activePlayerIds = []
        context.addSystemAction(ForceAnnouncement, { revealsInfo: true })
    }

    onAction(): MachineState {
        return MachineState.Playing
    }
}
