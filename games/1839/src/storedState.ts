import type { HexReservation, StationReservation } from '@tabletop/18xx'
import { Map1839 } from './map.js'
import type { State1839 } from './state.js'

// Once Amsterdam is upgraded its city ids may differ from the printed tile's, so only a printed
// Amsterdam is migrated; the one game begun before logic 0.3.0 had not upgraded it.
function printedCityFree(state: State1839, printed: StationReservation): boolean {
    const { companyId, locationId, nodeId } = printed
    return (
        !state.tileInventory.placements[locationId] &&
        !state.stationReservations.some((held) => held.companyId === companyId) &&
        (state.hexReservations ?? []).some(
            (held) => held.companyId === companyId && held.locationId === locationId
        ) &&
        !state.stations.some(
            (station) =>
                station.status === 'placed' &&
                station.position.locationId === locationId &&
                (station.companyId === companyId || station.position.nodeId === nodeId)
        )
    )
}

/**
 * Reads a game begun before NCS's printed Amsterdam city (logic 0.3.0) as one begun after it:
 * NCS holds the city instead of a space anywhere on the hex, while that city is still free.
 */
export function migrateStoredState1839(state: State1839): State1839 {
    const printed = Map1839.stationReservations().filter((home) => printedCityFree(state, home))
    if (!printed.length) return state
    const moved = (held: HexReservation) =>
        printed.some(
            (home) => home.companyId === held.companyId && home.locationId === held.locationId
        )
    return {
        ...state,
        stationReservations: [...state.stationReservations, ...printed],
        hexReservations: (state.hexReservations ?? []).filter((held) => !moved(held))
    }
}
