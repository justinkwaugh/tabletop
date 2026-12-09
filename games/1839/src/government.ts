import { assert } from '@tabletop/common'
import type { Station, StationPosition, StationState } from '@tabletop/18xx'
import { GovernmentId1839 } from './ids.js'

/** The government's stations are not limited in number (§2), so each is made as it is placed. */
export function addGovernmentStation(state: StationState, position: StationPosition): void {
    const used = new Set(state.stations.map((station) => station.id))
    let number = 1
    while (used.has(`${GovernmentId1839}:${number}`)) number++
    state.stations.push({
        id: `${GovernmentId1839}:${number}`,
        companyId: GovernmentId1839,
        status: 'placed',
        position: { ...position }
    })
}

export function isGovernmentStation(station: Pick<Station, 'companyId'>): boolean {
    return station.companyId === GovernmentId1839
}

/** Whether the city holds a government station, which never closes it to a local (§14.4). */
export function cityHasGovernmentStation(
    state: Pick<StationState, 'stations'>,
    locationId: string,
    nodeId: string
): boolean {
    return state.stations.some(
        (station) =>
            isGovernmentStation(station) &&
            station.status === 'placed' &&
            station.position.locationId === locationId &&
            station.position.nodeId === nodeId
    )
}

/** Returns a placed station to its company's charter, a government station taking its place. */
export function returnStationToCharter(state: StationState, stationId: string): void {
    const station = state.stations.find((entry) => entry.id === stationId)
    assert(station?.status === 'placed', 'Only a placed station returns to its charter')
    state.stations = state.stations.map((entry): Station =>
        entry.id === stationId
            ? { id: station.id, companyId: station.companyId, status: 'available' }
            : entry
    )
    addGovernmentStation(state, station.position)
}

/** Moves a placed station to another space, taking the place of a government station there. */
export function moveStation(
    state: StationState,
    stationId: string,
    position: StationPosition
): void {
    state.stations = state.stations.flatMap((entry): Station[] => {
        if (entry.id === stationId && entry.status === 'placed')
            return [{ ...entry, position: { ...position } }]
        const replaced =
            entry.status === 'placed' &&
            isGovernmentStation(entry) &&
            entry.position.locationId === position.locationId &&
            entry.position.nodeId === position.nodeId &&
            entry.position.slot === position.slot
        return replaced ? [] : [entry]
    })
}
