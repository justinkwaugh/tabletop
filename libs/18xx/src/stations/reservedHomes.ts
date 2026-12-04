import { getCompany } from '../finance/finance.js'
import { homeStationId, type StationPosition } from '../map/station.js'
import {
    StationPlacement,
    type HomeStation,
    type HomeStationChoice,
    type OperatingStationState,
    type StationRules
} from './stationPlacement.js'

/**
 * Home stations placed as the stock round that floats a company ends, in the city its map
 * reservation names; where it reserves both cities of a hex, as 1880's QSR and SCR (§X) and
 * Romania's VRL (§VII.3.4), its director chooses while both are open.
 */
export function reservedHomeStations(
    companyIds: readonly string[],
    stationRules: () => StationRules
): Pick<StationRules, 'pendingHomes' | 'homeChoice'> {
    /** The floated companies whose home stations still wait. */
    function companiesPlacingHomes(state: OperatingStationState): string[] {
        return companyIds.filter((companyId) => {
            const company = getCompany(state, companyId)
            const home = state.stations.find((station) => station.id === homeStationId(companyId))
            return company.floated && !company.closed && home?.status === 'available'
        })
    }

    /** The reserved cities still open to the company's home. */
    function openHomeCities(state: OperatingStationState, companyId: string): StationPosition[] {
        const placement = new StationPlacement(state, stationRules())
        return state.stationReservations
            .filter((reservation) => reservation.companyId === companyId)
            .flatMap(({ locationId, nodeId }) => {
                const [slot] = placement.openSlots(companyId, locationId, nodeId)
                return slot === undefined ? [] : [{ locationId, nodeId, slot }]
            })
    }

    return {
        pendingHomes(state): HomeStation[] {
            return companiesPlacingHomes(state).flatMap((companyId) => {
                const open = openHomeCities(state, companyId)
                return open.length === 1
                    ? [
                          {
                              stationId: homeStationId(companyId),
                              locationId: open[0].locationId,
                              nodeId: open[0].nodeId
                          }
                      ]
                    : []
            })
        },
        homeChoice(state): HomeStationChoice | undefined {
            for (const companyId of companiesPlacingHomes(state)) {
                const positions = openHomeCities(state, companyId)
                if (positions.length > 1)
                    return {
                        companyId,
                        stationId: homeStationId(companyId),
                        positions: positions.map(({ locationId, nodeId }) => ({
                            locationId,
                            nodeId
                        }))
                    }
            }
            return undefined
        }
    }
}
