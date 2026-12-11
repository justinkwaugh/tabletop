import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedUrGameState } from '../model/gameState.js'
import {
    AnsweringRequestStateHandler,
    BarahshumWindowStateHandler,
    EriduDiggingStateHandler,
    PayingTributeStateHandler,
    StateTurnStateHandler
} from '../stateHandlers/development.js'
import { DividingNationsStateHandler, NationAuctionStateHandler } from '../stateHandlers/nations.js'
import {
    ChoosingHarvestUseStateHandler,
    CollectingHarvestsStateHandler,
    DistributingWaterStateHandler,
    EndOfGameStateHandler,
    FlowingWaterStateHandler
} from '../stateHandlers/rain.js'
import { SettlementStateHandler } from '../stateHandlers/settlement.js'
import { MachineState } from './states.js'

export const UrStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedUrGameState>
> = {
    [MachineState.DividingNations]: new DividingNationsStateHandler(),
    [MachineState.NationAuction]: new NationAuctionStateHandler(),
    [MachineState.Settlement]: new SettlementStateHandler(),
    [MachineState.PayingTribute]: new PayingTributeStateHandler(),
    [MachineState.EriduDigging]: new EriduDiggingStateHandler(),
    [MachineState.BarahshumWindow]: new BarahshumWindowStateHandler(),
    [MachineState.StateTurn]: new StateTurnStateHandler(),
    [MachineState.AnsweringRequest]: new AnsweringRequestStateHandler(),
    [MachineState.FlowingWater]: new FlowingWaterStateHandler(),
    [MachineState.DistributingWater]: new DistributingWaterStateHandler(),
    [MachineState.CollectingHarvests]: new CollectingHarvestsStateHandler(),
    [MachineState.ChoosingHarvestUse]: new ChoosingHarvestUseStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
