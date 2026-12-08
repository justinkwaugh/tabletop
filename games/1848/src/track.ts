import { sameStopCounts, type TrackRules } from '@tabletop/18xx'
import { ComHomeIds1848 } from './com.js'
import { CommonwealthId1848 } from './companies.js'
import { Map1848 } from './map.js'
import { TileSet1848 } from './tiles.js'
import { Phases1848 } from './trains.js'

/** From the first 3-train a company may lay a second yellow tile (§7.4.2, §9.3). */
const SecondLayPhaseId = '3'

export const TrackRules1848: TrackRules = {
    map: Map1848,
    tileSet: TileSet1848,
    colorOrder: ['white', 'yellow', 'green', 'brown', 'gray'],
    availableColors: (state) => Phases1848.phase(state.phaseId).tileColors,
    // One yellow lay or one upgrade; from the first 3, two yellow lays instead (§7.4.2, §7.5.1).
    allowance(state, color, upgrade) {
        const lays = state.trackStep?.lays ?? []
        if (!lays.length) return { cost: 0 }
        if (
            lays.length === 1 &&
            Phases1848.isAtLeast(state.phaseId, SecondLayPhaseId) &&
            !lays[0].upgrade &&
            !upgrade &&
            color === 'yellow'
        )
            return { cost: 0 }
        return {
            reason: Phases1848.isAtLeast(state.phaseId, SecondLayPhaseId)
                ? 'A company lays two yellow tiles or makes one upgrade.'
                : 'A company lays one yellow tile until the first 3-train.'
        }
    },
    preservesStops: sameStopCounts,
    // An upgrade need not help the company, so long as it can run on the tile (§7.5.1, §7.5.3).
    useful: ({ home, connected }) => home || connected,
    homeLocations: (companyId) =>
        companyId === CommonwealthId1848 ? ComHomeIds1848 : Map1848.reservedLocationIds(companyId),
    terrainCost: (_state, _request, cost) => cost,
    // The COM's home may lie beside a full city until an upgrade opens a space (§5.3.6).
    sharesFullCities: true,
    restriction: () => undefined
}
