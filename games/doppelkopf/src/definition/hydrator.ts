import { GameAction, type GameHydrator, type HydratedAction } from '@tabletop/common'
import {
    HydratedDeclineArmut,
    HydratedPassArmut,
    HydratedReturnArmut,
    HydratedTakeArmut,
    isDeclineArmut,
    isPassArmut,
    isReturnArmut,
    isTakeArmut
} from '../actions/armut.js'
import { HydratedAnnounce, isAnnounce } from '../actions/announce.js'
import { HydratedForceAnnouncement, isForceAnnouncement } from '../actions/forceAnnouncement.js'
import { HydratedDealHand, isDealHand } from '../actions/dealHand.js'
import { HydratedEndHand, isEndHand } from '../actions/endHand.js'
import { HydratedPlayCard, isPlayCard } from '../actions/playCard.js'
import { HydratedReserve, isReserve } from '../actions/reserve.js'
import {
    HydratedResolveReservations,
    isResolveReservations
} from '../actions/resolveReservations.js'
import { HydratedDoppelkopfGameState, type DoppelkopfProjectedState } from '../model/gameState.js'

export class DoppelkopfHydrator implements GameHydrator<
    DoppelkopfProjectedState,
    HydratedDoppelkopfGameState
> {
    hydrateAction(data: GameAction): HydratedAction {
        switch (true) {
            case isDealHand(data):
                return new HydratedDealHand(data)
            case isReserve(data):
                return new HydratedReserve(data)
            case isResolveReservations(data):
                return new HydratedResolveReservations(data)
            case isPassArmut(data):
                return new HydratedPassArmut(data)
            case isTakeArmut(data):
                return new HydratedTakeArmut(data)
            case isDeclineArmut(data):
                return new HydratedDeclineArmut(data)
            case isReturnArmut(data):
                return new HydratedReturnArmut(data)
            case isForceAnnouncement(data):
                return new HydratedForceAnnouncement(data)
            case isAnnounce(data):
                return new HydratedAnnounce(data)
            case isPlayCard(data):
                return new HydratedPlayCard(data)
            case isEndHand(data):
                return new HydratedEndHand(data)
            default:
                throw new Error(`Unknown action type ${data.type}`)
        }
    }

    hydrateState(state: DoppelkopfProjectedState): HydratedDoppelkopfGameState {
        return new HydratedDoppelkopfGameState(state)
    }
}
