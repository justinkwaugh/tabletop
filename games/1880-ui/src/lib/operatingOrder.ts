import {
    MajorIds1880,
    Market1880,
    ParSlotsPerPrice,
    ParSpaceIds1880,
    requireState1880
} from '@tabletop/1880'
import { operatingOrderList, type OperatingOrderView } from '@tabletop/18xx-ui'

export type {
    OperatingOrderRow,
    OperatingOrderSlot,
    OperatingOrderView,
    OperatingStanding
} from '@tabletop/18xx-ui'

/**
 * The operating order list printed at the board's left edge (§IX, §XII): four slots at each par
 * price; once the last 8-train has left the bank, the round the game ends in (§XV).
 */
export function operatingOrderList1880(stateObject: object): OperatingOrderView {
    const state = requireState1880(stateObject)
    return operatingOrderList(state, {
        market: Market1880,
        parSpaceIds: ParSpaceIds1880,
        parSlotsPerPrice: ParSlotsPerPrice,
        majorIds: MajorIds1880,
        finalRound: () =>
            state.lastEightRound === undefined ? undefined : state.lastEightRound + 3
    })
}
