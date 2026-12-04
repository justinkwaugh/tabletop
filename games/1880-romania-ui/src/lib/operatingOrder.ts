import {
    MarketRomania,
    ParSlotsPerPrice,
    ParSpaceIdsRomania,
    requireStateRomania,
    setupRomania
} from '@tabletop/1880-romania'
import { operatingOrderList, type OperatingOrderView } from '@tabletop/18xx-ui'

/**
 * The round track printed on the board (§VII.1): four rows at each par price; once the last
 * 6E-train has left the bank, the round the game ends in (§IX.1).
 */
export function operatingOrderListRomania(stateObject: object): OperatingOrderView {
    const state = requireStateRomania(stateObject)
    return operatingOrderList(state, {
        market: MarketRomania,
        parSpaceIds: ParSpaceIdsRomania,
        parSlotsPerPrice: ParSlotsPerPrice,
        majorIds: setupRomania(state).majorIds,
        finalRound: () =>
            state.finalTrainRound === undefined ? undefined : state.finalTrainRound + 3
    })
}
