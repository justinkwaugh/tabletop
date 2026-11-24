import {
    TerminalStateHandler,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { BiddingStateHandler } from '../stateHandlers/bidding.js'
import { ChoosingCardStateHandler } from '../stateHandlers/choosingCard.js'
import { ChoosingGrowthStateHandler } from '../stateHandlers/choosingGrowth.js'
import { ConstructingTrackStateHandler } from '../stateHandlers/constructingTrack.js'
import { FreeBuildStateHandler } from '../stateHandlers/freeBuild.js'
import { MachineState } from './states.js'

export const PrairieStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedPrairieGameState>
> = {
    [MachineState.Bidding]: new BiddingStateHandler(),
    [MachineState.FreeBuild]: new FreeBuildStateHandler(),
    [MachineState.ChoosingCard]: new ChoosingCardStateHandler(),
    [MachineState.ChoosingGrowth]: new ChoosingGrowthStateHandler(),
    [MachineState.ConstructingTrack]: new ConstructingTrackStateHandler(),
    [MachineState.DelegatedBuild]: new TerminalStateHandler(),
    [MachineState.OfferingStock]: new TerminalStateHandler(),
    [MachineState.PayingDividends]: new TerminalStateHandler(),
    [MachineState.EndOfGame]: new TerminalStateHandler()
}
