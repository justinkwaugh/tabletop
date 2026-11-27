import {
    TerminalStateHandler,
    type HydratedAction,
    type MachineStateHandler
} from '@tabletop/common'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { ChoosingDecisionStateHandler } from '../stateHandlers/choosingDecision.js'
import { ShareBiddingStateHandler } from '../stateHandlers/shareBidding.js'
import { MachineState } from './states.js'

export const WabashStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedWabashGameState>
> = {
    [MachineState.ShareBidding]: new ShareBiddingStateHandler(),
    [MachineState.ChoosingDecision]: new ChoosingDecisionStateHandler(),
    [MachineState.Expanding]: new TerminalStateHandler(),
    [MachineState.ResolvingEvents]: new TerminalStateHandler(),
    [MachineState.EndOfGame]: new TerminalStateHandler()
}
