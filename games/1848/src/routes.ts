import { usesStationAt, type RouteRules, type TrainDefinition } from '@tabletop/18xx'
import { AliceSpringsIds1848, KCityIds1848, Map1848 } from './map.js'
import { KBonusSourceId1848 } from './names.js'
import { TileSet1848 } from './tiles.js'
import { TrainDepot1848, isGhanTrain, revenueStage1848 } from './trains.js'

/** The K-K bonus by how many K cities one route visits: £50 for each beyond the first (§10.4). */
const KBonuses = [0, 0, 50, 100, 150, 200]

/** Whether a hex side lies on a colony border, where track changes gauge (§7.6). */
export function crossesColonyBorder(locationId: string, edge: number): boolean {
    return !!Map1848.location(locationId).borders?.some(
        (border) => border.edge === edge && border.kind === 'province'
    )
}

/** Every train but a D and the 2E counts the gauge changes it crosses (§7.6, §8.2.4, §8.2.5). */
function countsGaugeChanges(train: TrainDefinition): boolean {
    return train.distance.maximum !== 'unlimited' && !isGhanTrain(train.id)
}

function isAliceSprings(locationId: string): boolean {
    return AliceSpringsIds1848.includes(locationId)
}

export const RouteRules1848: RouteRules = {
    map: Map1848,
    tileSet: TileSet1848,
    depot: TrainDepot1848,
    revenueStage: (state) => revenueStage1848(state.phaseId),
    requiresCity: () => false,
    countedCrossings: { side: crossesColonyBorder, counts: countsGaugeChanges },
    revenuePolicy: (train) =>
        isGhanTrain(train.id)
            ? {}
            : {
                  stopCountBonus: {
                      locationIds: KCityIds1848,
                      amounts: KBonuses,
                      sourceId: KBonusSourceId1848
                  }
              },
    // The 2E runs from one of its company's stations to Alice Springs (§8.2.5).
    endsRoutes: (state, companyId, center, train) =>
        !train ||
        !isGhanTrain(train.id) ||
        isAliceSprings(center.locationId) ||
        usesStationAt(state, companyId, center.locationId, center.nodeId),
    requiredLocations: (train) => (isGhanTrain(train.id) ? AliceSpringsIds1848 : undefined)
}
