import {
    TrackNetwork,
    type RailwayMapState,
    type StationReservation,
    type StationState
} from '@tabletop/18xx'

/** The company's placed stations, or where ``homes`` places it before it has any. */
export function companyFocusLocations(
    state: Pick<StationState, 'stations'>,
    companyId: string,
    homes: readonly StationReservation[]
): string[] {
    const placed = state.stations
        .filter((station) => station.status === 'placed')
        .filter((station) => station.companyId === companyId)
        .map((station) => station.position.locationId)
    return [
        ...new Set(
            placed.length
                ? placed
                : homes
                      .filter((reservation) => reservation.companyId === companyId)
                      .map((reservation) => reservation.locationId)
        )
    ]
}

export function companyNetworkFocusLocations(
    map: RailwayMapState,
    state: StationState,
    companyId: string,
    homes: readonly StationReservation[]
): string[] {
    const network = new TrackNetwork(map, state, companyId)
    const locations = map.map.definition.locations
        .filter(({ id }) => map.tile(id).face.paths.some((path) => network.usesPath(id, path.id)))
        .map(({ id }) => id)
    return [...new Set([...companyFocusLocations(state, companyId, homes), ...locations])]
}
