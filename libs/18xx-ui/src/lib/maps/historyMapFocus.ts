import {
    isDistributeEarnings,
    isPlaceStation,
    isLayTile,
    isPrivateTileLay,
    isRespondToTrackConsent,
    isRunTrains,
    nextOperatingCompany,
    type EighteenXXState,
    type RouteResult,
    type TrainRoute
} from '@tabletop/18xx'
import { assertExists, type GameAction } from '@tabletop/common'
import { recordedRunRoutes, runLocationIds } from '../routes/routePresentation.js'
import { companyFocusLocations } from './companyFocusLocations.js'
import { shownReservations } from './shownReservations.js'
import type { MapViewDefinition } from './stationPresentation.js'

function historyRunRoutes(
    state: EighteenXXState,
    action?: GameAction
): readonly (TrainRoute | RouteResult)[] {
    if (!action) return []
    if (isRunTrains(action)) return recordedRunRoutes(action)
    if (!isDistributeEarnings(action) || state.routeStep?.companyId !== action.companyId) return []
    assertExists(state.routeStep.result, 'Distributed earnings require the recorded train run')
    return state.routeStep.result.routes
}

export function historyMapFocus(
    state: EighteenXXState,
    view: Pick<MapViewDefinition, 'unreservedHomes'>,
    action?: GameAction
) {
    const routes = historyRunRoutes(state, action)
    if (routes.length) {
        return {
            locations: runLocationIds(routes),
            routes
        }
    }
    if (action && (isLayTile(action) || isPrivateTileLay(action))) {
        return {
            locations: [action.locationId],
            routes,
            selection: { kind: 'hex' as const, locationId: action.locationId }
        }
    }
    if (action && isRespondToTrackConsent(action) && action.metadata?.accepted) {
        const locationId = action.metadata.request.details.locationId
        return { locations: [locationId], routes, selection: { kind: 'hex' as const, locationId } }
    }
    if (action && isPlaceStation(action)) {
        const locationId = action.position.locationId
        return { locations: [locationId], routes, selection: { kind: 'hex' as const, locationId } }
    }
    const companyId =
        state.stockRound.completed && !state.result ? nextOperatingCompany(state) : undefined
    const locations = companyId
        ? companyFocusLocations(
              state,
              companyId,
              shownReservations(state.stationReservations, view, state)
          )
        : []
    return { locations, routes }
}
