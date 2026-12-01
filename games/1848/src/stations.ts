import {
    RailwayMapState,
    charterStationCost,
    getCompany,
    homeStationId,
    nextOperatingCompany,
    type HomeStation,
    type OperatingStationState,
    type StationRules
} from '@tabletop/18xx'
import { ComHomeIds1848 } from './com.js'
import { CommonwealthId1848 } from './companies.js'
import { Map1848 } from './map.js'
import { StationCosts1848, StationCounts1848 } from './opening.js'
import { TileSet1848 } from './tiles.js'

/** The city of a home hex, its single city on any tile the hex takes. */
function homeCity(state: OperatingStationState, locationId: string): string | undefined {
    return new RailwayMapState(Map1848, TileSet1848, state.tileInventory)
        .tile(locationId)
        .face.nodes.find((node) => node.kind === 'city')?.id
}

/**
 * The COM places its two free homes, in Sydney and Adelaide, as it first operates, beside a full
 * city if need be (§5.3.6, §7.7.1).
 */
function comHomes(state: OperatingStationState): HomeStation[] {
    const stations = state.stations.filter(
        (station) => station.companyId === CommonwealthId1848 && station.status === 'available'
    )
    // Its homes are its first stations: once any is down, none is pending.
    if (stations.length < StationCounts1848[CommonwealthId1848]) return []
    return ComHomeIds1848.flatMap((locationId, index) => {
        const nodeId = homeCity(state, locationId)
        const station = stations[index]
        return nodeId && station
            ? [{ stationId: station.id, locationId, nodeId, besideWhenFull: true as const }]
            : []
    })
}

export const StationRules1848: StationRules = {
    map: Map1848,
    tileSet: TileSet1848,
    placementCost: charterStationCost(StationCosts1848),
    // One station a turn besides the home (§7.7.4).
    placementLimit: () => 1,
    pendingHomes(state) {
        const companyId = nextOperatingCompany(state)
        if (!companyId || !getCompany(state, companyId).floated) return []
        if (companyId === CommonwealthId1848) return comHomes(state)
        const station = state.stations.find((entry) => entry.id === homeStationId(companyId))
        const reservation = state.stationReservations.find((entry) => entry.companyId === companyId)
        if (station?.status !== 'available' || !reservation) return []
        return [
            {
                stationId: station.id,
                locationId: reservation.locationId,
                nodeId: reservation.nodeId
            }
        ]
    }
}
