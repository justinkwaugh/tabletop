import {
    hasTurnMark,
    type FleetTrainPolicy,
    type RevenueCenter,
    type RouteRules,
    type StationState,
    type TrainRunningState,
    type TurnMarkState
} from '@tabletop/18xx'
import { isLocal } from './companies.js'
import { cityHasGovernmentStation } from './government.js'
import { Map1839, RuhrgebiedIds1839 } from './map.js'
import { requireState1839 } from './state.js'
import { TileSet1839 } from './tiles.js'
import { TrainDepot1839, isRTrain, revenueStage1839 } from './trains.js'

/** What marks a station its company has just swapped, which serves no route this turn (§8.3.2.3). */
export function swappedMark(stationId: string): string {
    return `swapped:${stationId}`
}

/** Every train is paid for off-boards, and R trains for what other trains count too (§16). */
const FleetTrains: Readonly<Record<string, FleetTrainPolicy>> = Object.fromEntries(
    TrainDepot1839.definition.trains.map(({ id }) => [
        id,
        { repeats: isRTrain(id) ? ['city', 'town', 'offboard'] : ['offboard'] } as const
    ])
)

/** Locals are never stopped by the government's stations (§14.3.2.2.1). */
export function passesGovernment(
    state: Pick<StationState, 'stations'>,
    companyId: string,
    { locationId, nodeId }: RevenueCenter
): boolean {
    return isLocal(companyId) && cityHasGovernmentStation(state, locationId, nodeId)
}

function isOffboard(locationId: string): boolean {
    return !!Map1839.location(locationId).stopGroup
}

/** Locals run to no off-board (§14.3.2.2.1). */
export function stopAllowed1839(
    _state: object,
    companyId: string,
    { locationId }: RevenueCenter
): boolean {
    return !(isLocal(companyId) && isOffboard(locationId))
}

/** Stations a company swapped this turn anchor none of its routes (§8.3.2.3). */
function stationServes(
    state: TrainRunningState,
    companyId: string,
    center: RevenueCenter
): boolean {
    const marks: TurnMarkState = requireState1839(state)
    return state.stations.some(
        (station) =>
            station.companyId === companyId &&
            station.status === 'placed' &&
            station.position.locationId === center.locationId &&
            station.position.nodeId === center.nodeId &&
            !hasTurnMark(marks, swappedMark(station.id))
    )
}

/** Every route calls at two cities or towns, one of them with its company's station (§16.2). */
const StopsPerRoute = 2

export const RouteRules1839: RouteRules = {
    map: Map1839,
    tileSet: TileSet1839,
    depot: TrainDepot1839,
    revenueStage: (state) => revenueStage1839(state.phaseId),
    requiresCity: () => true,
    minimumCitiesAndTowns: StopsPerRoute,
    passesStations: passesGovernment,
    stopAllowed: stopAllowed1839,
    stationServes,
    fleet: {
        payOnce: {},
        trains: FleetTrains,
        matchedEnds: {
            stops: RuhrgebiedIds1839.flatMap((locationId) =>
                Map1839.location(locationId).preprintedTile.nodes.map((node) => ({
                    locationId,
                    nodeId: node.id
                }))
            ),
            offboardMultiple: 2
        }
    }
}
