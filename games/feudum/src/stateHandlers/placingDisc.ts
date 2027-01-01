import {
    assertExists,
    type HydratedAction,
    type MachineStateHandler,
    MachineContext
} from '@tabletop/common'
import { HydratedPlaceDisc, isPlaceDisc, PlaceDisc, placeDiscOffer } from '../actions/placeDisc.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { currentFollowUp, followUpSeat } from '../model/followUps.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'
import { stateAfterCardStep } from './cardTurns.js'

/** R-4.7, R-4.9-H1, R-3.7.5 The follow-up's player places or keeps a disc. */
export class PlacingDiscStateHandler implements MachineStateHandler<
    HydratedPlaceDisc,
    HydratedFeudumGameState
> {
    isValidAction(
        action: HydratedAction,
        _context: MachineContext<HydratedFeudumGameState>
    ): action is HydratedPlaceDisc {
        return isPlaceDisc(action)
    }

    validActionsForPlayer(
        playerId: string,
        context: MachineContext<HydratedFeudumGameState>
    ): ActionType[] {
        const state = context.gameState
        return currentFollowUp(state) && followUpSeat(state) === playerId
            ? [ActionType.PlaceDisc]
            : []
    }

    /**
     * R-3.7-H1 Once the disc is on the voyage track, its step is a System `PlaceDisc` in the
     * cascade of the press that reached it, so one Undo takes back both, unless the step draws.
     */
    enter(context: MachineContext<HydratedFeudumGameState>) {
        const state = context.gameState
        assertExists(currentFollowUp(state), 'R-4.7 A follow-up is being decided')
        const seat = followUpSeat(state)
        state.activePlayerIds = [seat]
        const offer = placeDiscOffer(state, seat)
        if (offer?.disc === 'voyage' && offer.advances) {
            context.addSystemAction(PlaceDisc, { playerId: seat, place: true })
        }
    }

    onAction(
        _action: HydratedPlaceDisc,
        context: MachineContext<HydratedFeudumGameState>
    ): MachineState {
        return stateAfterCardStep(context)
    }
}
