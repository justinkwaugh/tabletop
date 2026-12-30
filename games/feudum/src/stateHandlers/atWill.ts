import type { HydratedAction, MachineContext, MachineStateHandler } from '@tabletop/common'
import {
    isPlaceVessel,
    placeVesselOffers,
    type HydratedPlaceVessel
} from '../actions/placeVessel.js'
import {
    isPlayMandate,
    playMandateOffers,
    type HydratedPlayMandate
} from '../actions/playMandate.js'
import {
    isReclaimImmunitySeal,
    reclaimImmunitySealOffers,
    type HydratedReclaimImmunitySeal
} from '../actions/reclaimImmunitySeal.js'
import {
    isSpendRegionTile,
    spendRegionTileOffers,
    type HydratedSpendRegionTile
} from '../actions/spendRegionTile.js'
import { ActionType } from '../definition/actions.js'
import type { MachineState } from '../definition/states.js'
import type { HydratedFeudumGameState } from '../model/gameState.js'

/** R-4.4-H1, R-3.14-H2, R-4.4-H5 */
export type AtWillAction =
    | HydratedPlayMandate
    | HydratedSpendRegionTile
    | HydratedPlaceVessel
    | HydratedReclaimImmunitySeal

export function isAtWillAction(action: HydratedAction): action is AtWillAction {
    return (
        isPlayMandate(action) ||
        isSpendRegionTile(action) ||
        isPlaceVessel(action) ||
        isReclaimImmunitySeal(action)
    )
}

/** R-4.4-H1, R-4.2.2 Reads writs only through offers that take a projected state. */
export function atWillOffers(state: HydratedFeudumGameState, playerId: string): ActionType[] {
    const open = (offered: boolean, type: ActionType) => (offered ? [type] : [])
    return [
        ...open(
            playMandateOffers(state, playerId).some((offer) => !offer.refused),
            ActionType.PlayMandate
        ),
        ...open(spendRegionTileOffers(state, playerId).length > 0, ActionType.SpendRegionTile),
        ...open(placeVesselOffers(state, playerId).length > 0, ActionType.PlaceVessel),
        ...open(
            reclaimImmunitySealOffers(state, playerId).length > 0,
            ActionType.ReclaimImmunitySeal
        )
    ]
}

type FeudumStateHandler = MachineStateHandler<HydratedAction, HydratedFeudumGameState>

/**
 * R-4.4-H1 Also takes the at-will actions its seat may send now. `after` is where play stands once
 * one applies.
 */
export function withAtWill(
    handler: FeudumStateHandler,
    after: (context: MachineContext<HydratedFeudumGameState>) => MachineState
): FeudumStateHandler {
    return {
        isValidAction: (action, context) =>
            isAtWillAction(action) || handler.isValidAction(action, context),
        validActionsForPlayer: (playerId, context) => {
            const types = handler.validActionsForPlayer(playerId, context)
            return [
                ...types,
                ...atWillOffers(context.gameState, playerId).filter((type) => !types.includes(type))
            ]
        },
        enter: (context) => handler.enter(context),
        onAction: (action, context) =>
            isAtWillAction(action) ? after(context) : handler.onAction(action, context)
    }
}
