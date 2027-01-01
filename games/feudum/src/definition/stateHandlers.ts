import type { HydratedAction, MachineStateHandler } from '@tabletop/common'
import { MachineState } from './states.js'
import { CollectingLandscapesStateHandler } from '../stateHandlers/collectingLandscapes.js'
import { ChoosingStartingGoodsStateHandler } from '../stateHandlers/choosingStartingGoods.js'
import { DawnStateHandler } from '../stateHandlers/dawn.js'
import { DiscardingWritsStateHandler } from '../stateHandlers/discardingWrits.js'
import { InspectingHarvestStateHandler } from '../stateHandlers/inspectingHarvest.js'
import { KeepingWritsStateHandler } from '../stateHandlers/keepingWrits.js'
import { AwaitingDefenceStateHandler } from '../stateHandlers/awaitingDefence.js'
import { AwaitingImmunityStateHandler } from '../stateHandlers/awaitingImmunity.js'
import { CommittingAttackStateHandler } from '../stateHandlers/committingAttack.js'
import { EndOfGameStateHandler } from '../stateHandlers/endOfGame.js'
import { EndOfRoundStateHandler } from '../stateHandlers/endOfRound.js'
import { NourishingStateHandler } from '../stateHandlers/nourishing.js'
import { ProgressRollStateHandler } from '../stateHandlers/progressRoll.js'
import { PlacingDiscStateHandler } from '../stateHandlers/placingDisc.js'
import { PlacingStartingPawnStateHandler } from '../stateHandlers/placingStartingPawn.js'
import { PlayingCardsStateHandler } from '../stateHandlers/playingCards.js'
import { ReplenishingStateHandler } from '../stateHandlers/replenishing.js'
import { SelectingHandsStateHandler } from '../stateHandlers/selectingHands.js'
import { withDiscardAnyTime } from '../stateHandlers/anyTime.js'
import { withAtWill } from '../stateHandlers/atWill.js'
import { StoringSulfurStateHandler, withSulfurStoredFirst } from '../stateHandlers/storingSulfur.js'
import { stateAfterCardStep } from '../stateHandlers/cardTurns.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'

type FeudumStateHandler = MachineStateHandler<HydratedAction, HydratedFeudumGameState>

/** R-4.4-H5 Every state also takes a writ discarded at any time. */
function everyStateTakingDiscards(
    handlers: Record<MachineState, FeudumStateHandler>
): Record<MachineState, FeudumStateHandler> {
    const taking = { ...handlers }
    for (const state of Object.values(MachineState)) {
        taking[state] = withDiscardAnyTime(handlers[state])
    }
    return taking
}

export const FeudumStateHandlers: Record<MachineState, FeudumStateHandler> =
    everyStateTakingDiscards({
        [MachineState.ChoosingStartingGoods]: new ChoosingStartingGoodsStateHandler(),
        [MachineState.PlacingStartingPawn]: new PlacingStartingPawnStateHandler(),
        [MachineState.SelectingHands]: withSulfurStoredFirst(new SelectingHandsStateHandler()),
        [MachineState.PlayingCards]: withSulfurStoredFirst(new PlayingCardsStateHandler()),
        [MachineState.AwaitingDefence]: new AwaitingDefenceStateHandler(),
        // R-4.4-H1 A mandate off the asked seat's turn; the answer still follows.
        [MachineState.AwaitingImmunity]: withSulfurStoredFirst(
            withAtWill(new AwaitingImmunityStateHandler(), () => MachineState.AwaitingImmunity)
        ),
        // R-4.4-H1 Part-way through its own card the turn seat acts at will; the card goes on.
        [MachineState.CommittingAttack]: withSulfurStoredFirst(
            withAtWill(new CommittingAttackStateHandler(), () => MachineState.CommittingAttack)
        ),
        [MachineState.PlacingDisc]: withAtWill(new PlacingDiscStateHandler(), stateAfterCardStep),
        [MachineState.InspectingHarvest]: withAtWill(
            new InspectingHarvestStateHandler(),
            stateAfterCardStep
        ),
        [MachineState.KeepingWrits]: withAtWill(new KeepingWritsStateHandler(), stateAfterCardStep),
        [MachineState.StoringSulfur]: new StoringSulfurStateHandler(),
        [MachineState.DiscardingWrits]: new DiscardingWritsStateHandler(),
        [MachineState.Nourishing]: withSulfurStoredFirst(new NourishingStateHandler()),
        [MachineState.CollectingLandscapes]: new CollectingLandscapesStateHandler(),
        [MachineState.ProgressRoll]: new ProgressRollStateHandler(),
        [MachineState.Dawn]: new DawnStateHandler(),
        [MachineState.Replenishing]: new ReplenishingStateHandler(),
        [MachineState.EndOfRound]: new EndOfRoundStateHandler(),
        [MachineState.EndOfGame]: new EndOfGameStateHandler()
    })
