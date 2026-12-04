import { charterStationCost, reservedHomeStations, type StationRules } from '@tabletop/18xx'
import { Majors1880, StationCosts1880 } from './companies.js'
import { Map1880 } from './map.js'
import { MajorIds1880, isInvestor } from './stock.js'
import { TileSet1880 } from './tiles.js'
import { Phases1880 } from './trains.js'

const charterCost = charterStationCost(
    Object.fromEntries(Majors1880.map((company) => [company.id, StationCosts1880]))
)

/** Station markers cost twice as much from phase D (§X Placing station markers). */
const doubled = (state: { phaseId: string }) => Phases1880.isAtLeast(state.phaseId, 'D1')

/**
 * A company's home goes down as the share round that floats it ends; the QSR and SCR start in a
 * hex of two cities, either of which they may take while both are open (§X, §XII).
 */
const ReservedHomes1880 = reservedHomeStations(MajorIds1880, () => StationRules1880)

export const StationRules1880: StationRules = {
    map: Map1880,
    tileSet: TileSet1880,
    // The home station is free, the next ¥40 and the last ¥100, doubled in phase D (§X).
    placementCost: (state, stationId, context) =>
        charterCost(state, stationId, context) * (doubled(state) ? 2 : 1),
    // One station a turn; a foreign investor has only its home (§VII, §X).
    placementLimit: (_state, companyId) => (isInvestor(companyId) ? 0 : 1),
    pendingHomes: ReservedHomes1880.pendingHomes,
    homeChoice: ReservedHomes1880.homeChoice
}
