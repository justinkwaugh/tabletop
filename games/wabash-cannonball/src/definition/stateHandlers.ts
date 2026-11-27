import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedWabashGameState } from '../model/gameState.js'
import { ChoosingDecisionStateHandler } from '../stateHandlers/choosingDecision.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { ExpandingStateHandler } from '../stateHandlers/expanding.js'
import { ResolvingEventsStateHandler } from '../stateHandlers/resolvingEvents.js'
import { ShareBiddingStateHandler } from '../stateHandlers/shareBidding.js'
import { MachineState } from './states.js'

export const WabashStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedWabashGameState>
> = {
    [MachineState.ShareBidding]: new ShareBiddingStateHandler(),
    [MachineState.ChoosingDecision]: new ChoosingDecisionStateHandler(),
    [MachineState.Expanding]: new ExpandingStateHandler(),
    [MachineState.ResolvingEvents]: new ResolvingEventsStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
