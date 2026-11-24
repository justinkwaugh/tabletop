import {
    TerminalStateHandler,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import { MachineState } from './states.js'

export const PrairieStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedPrairieGameState>
> = {
    [MachineState.Bidding]: new TerminalStateHandler(),
    [MachineState.FreeBuild]: new TerminalStateHandler(),
    [MachineState.ChoosingCard]: new TerminalStateHandler(),
    [MachineState.ChoosingGrowth]: new TerminalStateHandler(),
    [MachineState.ConstructingTrack]: new TerminalStateHandler(),
    [MachineState.DelegatedBuild]: new TerminalStateHandler(),
    [MachineState.OfferingStock]: new TerminalStateHandler(),
    [MachineState.PayingDividends]: new TerminalStateHandler(),
    [MachineState.EndOfGame]: new TerminalStateHandler()
}
