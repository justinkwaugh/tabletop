import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import type { HydratedZarkCityGameState } from '../model/gameState.js'
import { BiddingStateHandler } from '../stateHandlers/bidding.js'
import { PlacingStartersStateHandler } from '../stateHandlers/placingStarters.js'
import { DrawingStateHandler } from '../stateHandlers/drawing.js'
import { ChoosingOptionStateHandler } from '../stateHandlers/choosingOption.js'
import { DiscardingStateHandler } from '../stateHandlers/discarding.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'

export const ZarkCityStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedZarkCityGameState>
> = {
    [MachineState.Bidding]: new BiddingStateHandler(),
    [MachineState.PlacingStarters]: new PlacingStartersStateHandler(),
    [MachineState.Drawing]: new DrawingStateHandler(),
    [MachineState.ChoosingOption]: new ChoosingOptionStateHandler(),
    [MachineState.Discarding]: new DiscardingStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
