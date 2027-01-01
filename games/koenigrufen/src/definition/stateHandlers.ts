import { SystemActionHandler, TrickPlayHandler } from '@tabletop/card-games'
import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { DealHand } from '../actions/dealHand.js'
import { EndHand } from '../actions/endHand.js'
import { GiveTalonCard } from '../actions/giveTalonCard.js'
import { PickUpTalon } from '../actions/pickUpTalon.js'
import { PlayCard } from '../actions/playCard.js'
import { RevealTalon } from '../actions/revealTalon.js'
import type { HydratedKoenigrufenGameState } from '../model/gameState.js'
import { AnnouncingStateHandler } from '../stateHandlers/announcing.js'
import { BiddingStateHandler } from '../stateHandlers/bidding.js'
import { CallingKingStateHandler } from '../stateHandlers/callingKing.js'
import { ChoosingContractStateHandler } from '../stateHandlers/choosingContract.js'
import { ChoosingTalonHalfStateHandler } from '../stateHandlers/choosingTalonHalf.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { LayingAwayStateHandler } from '../stateHandlers/layingAway.js'
import { afterPlayedCard } from '../stateHandlers/transitions.js'
import { MachineState } from './states.js'

export const KoenigrufenStateHandlers: Record<
    MachineState,
    MachineStateHandler<HydratedAction, HydratedKoenigrufenGameState>
> = {
    [MachineState.Dealing]: new SystemActionHandler(DealHand, () => MachineState.Bidding),
    [MachineState.Bidding]: new BiddingStateHandler(),
    [MachineState.ChoosingContract]: new ChoosingContractStateHandler(),
    [MachineState.CallingKing]: new CallingKingStateHandler(),
    [MachineState.RevealingTalon]: new SystemActionHandler(
        RevealTalon,
        () => MachineState.ChoosingTalonHalf
    ),
    [MachineState.ChoosingTalonHalf]: new ChoosingTalonHalfStateHandler(),
    [MachineState.PickingUpTalon]: new SystemActionHandler(
        PickUpTalon,
        () => MachineState.LayingAway
    ),
    [MachineState.LayingAway]: new LayingAwayStateHandler(),
    [MachineState.Announcing]: new AnnouncingStateHandler(),
    [MachineState.Playing]: new TrickPlayHandler(PlayCard, afterPlayedCard),
    [MachineState.GivingTalonCard]: new SystemActionHandler(GiveTalonCard, (state) =>
        state.isHandOver() ? MachineState.EndingHand : MachineState.Playing
    ),
    [MachineState.EndingHand]: new SystemActionHandler(EndHand, (state) =>
        state.isLastDeal() ? MachineState.EndOfGame : MachineState.Dealing
    ),
    [MachineState.EndOfGame]: new EndOfGameStateHandler()
}
