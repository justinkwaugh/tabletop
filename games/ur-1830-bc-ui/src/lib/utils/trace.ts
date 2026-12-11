import type { GameAction } from '@tabletop/common'
import {
    homeland,
    isAcquireNation,
    isBuyCard,
    isBuyLand,
    isDigCanal,
    isDissolveBarahshum,
    isDissolveCalah,
    isDistributeWater,
    isProposeAssimilation,
    isSellLand,
    isSettleNation,
    isUseDer,
    type HexId
} from '@tabletop/ur-1830-bc'

// The areas an action happened in, for the map to outline while history shows it. Actions with
// no place of their own (passes, bids, tribute, harvests) trace nothing.
export function tracedAreas(action: GameAction): HexId[] {
    if (isBuyLand(action) || isUseDer(action)) return [action.hexId]
    if (isSellLand(action)) return action.hexIds
    if (isDigCanal(action)) return action.path
    if (isDissolveBarahshum(action) || isDissolveCalah(action)) return [action.hexId]
    if (isBuyCard(action)) return action.hexId ? [action.hexId] : []
    if (isDistributeWater(action)) {
        return [action.hexId, ...action.irrigate, ...action.forward.map((entry) => entry.hexId)]
    }
    if (isAcquireNation(action) || isProposeAssimilation(action)) return homeland(action.nationId)
    if (isSettleNation(action) && action.metadata && action.metadata.kind !== 'auctionOpened') {
        return homeland(action.metadata.nationId)
    }
    return []
}
