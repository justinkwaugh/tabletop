import { Map1862, TileSet1862, homeNode, requireState1862 } from '@tabletop/1862'
import { RailwayMapState, homeStationId, type StationReservation } from '@tabletop/18xx'

/**
 * The homes of the companies in play whose home stations are not on the map. Once the LNER
 * forms no company may start (§10.3), so only a started company's home still waits.
 */
export function unreservedHomes(shown: object): StationReservation[] {
    const state = requireState1862(shown)
    const map = new RailwayMapState(Map1862, TileSet1862, state.tileInventory)
    const placed = new Set(
        state.stations.filter((station) => station.status === 'placed').map((station) => station.id)
    )
    return state.companies
        .filter(
            (company) =>
                !company.closed &&
                (company.started || !state.lner) &&
                !placed.has(homeStationId(company.id))
        )
        .map((company) => {
            const { locationId, city } = homeNode(map, company.id)
            return { companyId: company.id, locationId, nodeId: city.id }
        })
}
