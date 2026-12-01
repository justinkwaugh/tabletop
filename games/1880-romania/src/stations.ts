import {
    charterStationCost,
    reservedHomeStations,
    type StationPlacementState,
    type StationRules
} from '@tabletop/18xx'
import { amiraHomeChooser, isAmiraCompany } from './amira.js'
import { MajorsRomania, StationCostsRomania } from './companies.js'
import { MapRomania } from './map.js'
import { MajorIdsRomania, isInvestor } from './stock.js'
import { TileSetRomania } from './tiles.js'
import { PhasesRomania } from './trains.js'

const charterCost = charterStationCost(
    Object.fromEntries(MajorsRomania.map((company) => [company.id, StationCostsRomania]))
)

/** Station markers cost twice as much in phase D (§VII.3.4). */
const doubled = (state: { phaseId: string }) => PhasesRomania.isAtLeast(state.phaseId, 'D1')

/** Whether the station is one of Amira's companies'. */
function amiraStation(state: StationPlacementState, stationId: string): boolean {
    const station = state.stations.find((entry) => entry.id === stationId)
    return !!station && isAmiraCompany(state, station.companyId)
}

/**
 * A company's home goes down as the stock round in which it begins operating ends; the VRL's may
 * be either city of its hex, its director choosing (§VI.6, §VII.3.4).
 */
const ReservedHomesRomania = reservedHomeStations(MajorIdsRomania, () => StationRulesRomania)

export const StationRulesRomania: StationRules = {
    map: MapRomania,
    tileSet: TileSetRomania,
    // The home station is free, the second Ł40 and the third Ł100, doubled in phase D (§VII.3.4).
    // Amira's companies place theirs free (§XI.3).
    placementCost: (state, stationId, context) =>
        amiraStation(state, stationId)
            ? 0
            : charterCost(state, stationId, context) * (doubled(state) ? 2 : 1),
    // One station a turn; a foreign investor has only its home (§VII.3.4).
    placementLimit: (_state, companyId) => (isInvestor(companyId) ? 0 : 1),
    pendingHomes: ReservedHomesRomania.pendingHomes,
    homeChoice: ReservedHomesRomania.homeChoice,
    // The player placing an Amira company's stations chooses its home city (§XI.3).
    homeChooser: amiraHomeChooser
}
