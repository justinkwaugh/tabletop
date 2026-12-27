import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedDoppelkopfGameState } from '../model/gameState.js'
import {
    ArmutOfferingStateHandler,
    ArmutPassingStateHandler,
    ArmutReturningStateHandler
} from '../stateHandlers/armut.js'
import { DealingStateHandler } from '../stateHandlers/dealing.js'
import { EndingHandStateHandler } from '../stateHandlers/endingHand.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { ForcingAnnouncementStateHandler } from '../stateHandlers/forcingAnnouncement.js'
import { PlayingStateHandler } from '../stateHandlers/playing.js'
import { ReservingStateHandler } from '../stateHandlers/reserving.js'
import { ResolvingReservationsStateHandler } from '../stateHandlers/resolvingReservations.js'
import { MachineState } from './states.js'

export const DoppelkopfStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedDoppelkopfGameState>
> = {
    [MachineState.Dealing]: new DealingStateHandler(),
    [MachineState.Reserving]: new ReservingStateHandler(),
    [MachineState.ResolvingReservations]: new ResolvingReservationsStateHandler(),
    [MachineState.ArmutPassing]: new ArmutPassingStateHandler(),
    [MachineState.ArmutOffering]: new ArmutOfferingStateHandler(),
    [MachineState.ArmutReturning]: new ArmutReturningStateHandler(),
    [MachineState.Playing]: new PlayingStateHandler(),
    [MachineState.ForcingAnnouncement]: new ForcingAnnouncementStateHandler(),
    [MachineState.EndingHand]: new EndingHandStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
