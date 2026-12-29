import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedZarcanaGameState } from '../model/gameState.js'
import { BiddingStateHandler } from '../stateHandlers/bidding.js'
import { ChoosingOptionStateHandler } from '../stateHandlers/choosingOption.js'
import { DrawingStateHandler } from '../stateHandlers/drawing.js'
import { UsingPowersStateHandler } from '../stateHandlers/usingPowers.js'
import { PayingTributeStateHandler } from '../stateHandlers/payingTribute.js'
import { ScoringStateHandler } from '../stateHandlers/scoring.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const ZarcanaStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedZarcanaGameState>
> = {
    [MachineState.Bidding]: new BiddingStateHandler(),
    [MachineState.ChoosingOption]: new ChoosingOptionStateHandler(),
    [MachineState.Drawing]: new DrawingStateHandler(),
    [MachineState.UsingPowers]: new UsingPowersStateHandler(),
    [MachineState.PayingTribute]: new PayingTributeStateHandler(),
    [MachineState.Scoring]: new ScoringStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
