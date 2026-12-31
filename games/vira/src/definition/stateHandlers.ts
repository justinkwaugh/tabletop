import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import type { HydratedViraGameState } from '../model/gameState.js'
import { BiddingStateHandler } from '../stateHandlers/bidding.js'
import { DealingStateHandler } from '../stateHandlers/dealing.js'
import { DecidingStateHandler } from '../stateHandlers/deciding.js'
import { DiscardingStateHandler } from '../stateHandlers/discarding.js'
import { EndingHandStateHandler } from '../stateHandlers/endingHand.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { ExchangingStateHandler } from '../stateHandlers/exchanging.js'
import { NamingTrumpStateHandler } from '../stateHandlers/namingTrump.js'
import { OpponentsExchangingStateHandler } from '../stateHandlers/opponentsExchanging.js'
import { PlayingStateHandler } from '../stateHandlers/playing.js'
import { ShowingHandStateHandler } from '../stateHandlers/showingHand.js'
import { TakingStockStateHandler } from '../stateHandlers/takingStock.js'
import { TurningStateHandler } from '../stateHandlers/turning.js'
import { UpgradingStateHandler } from '../stateHandlers/upgrading.js'
import { MachineState } from './states.js'

export const ViraStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedViraGameState>
> = {
    [MachineState.Dealing]: new DealingStateHandler(),
    [MachineState.Bidding]: new BiddingStateHandler(),
    [MachineState.Upgrading]: new UpgradingStateHandler(),
    [MachineState.Turning]: new TurningStateHandler(),
    [MachineState.NamingTrump]: new NamingTrumpStateHandler(),
    [MachineState.TakingStock]: new TakingStockStateHandler(),
    [MachineState.Discarding]: new DiscardingStateHandler(),
    [MachineState.Exchanging]: new ExchangingStateHandler(),
    [MachineState.Deciding]: new DecidingStateHandler(),
    [MachineState.ShowingHand]: new ShowingHandStateHandler(),
    [MachineState.OpponentsExchanging]: new OpponentsExchangingStateHandler(),
    [MachineState.Playing]: new PlayingStateHandler(),
    [MachineState.EndingHand]: new EndingHandStateHandler(),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
