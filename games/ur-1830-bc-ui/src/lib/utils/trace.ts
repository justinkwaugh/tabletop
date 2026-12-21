import type { GameAction } from '@tabletop/common'
import {
    homeland,
    isAcquireNation,
    isBuyCard,
    isBuyLand,
    isCollectHarvests,
    isDigCanal,
    isDissolveBarahshum,
    isDissolveCalah,
    isDistributeWater,
    isProposeAssimilation,
    isSellLand,
    isSettleNation,
    isUseDer,
    canalId,
    type CanalId,
    type HexId
} from '@tabletop/ur-1830-bc'

// The areas an action happened in, for the map to outline while history shows it. Actions with
// no place of their own (passes, bids, tribute) trace nothing; a harvest traces the land it paid
// for.
export function tracedAreas(action: GameAction): HexId[] {
    if (isBuyLand(action) || isUseDer(action)) return [action.hexId]
    if (isSellLand(action)) return action.hexIds
    if (isDissolveCalah(action)) return [action.hexId]
    if (isBuyCard(action)) return action.hexId ? [action.hexId] : []
    if (isDistributeWater(action)) {
        return [action.hexId, ...action.irrigate, ...action.forward.map((entry) => entry.hexId)]
    }
    if (isCollectHarvests(action))
        return (action.metadata?.owners ?? []).map((owner) => owner.hexId)
    if (isAcquireNation(action) || isProposeAssimilation(action)) return homeland(action.nationId)
    if (isSettleNation(action) && action.metadata && action.metadata.kind !== 'auctionOpened') {
        return homeland(action.metadata.nationId)
    }
    return []
}

// The canals an action dug, which the map lights rather than the areas at their ends.
export function tracedCanals(action: GameAction): CanalId[] {
    if (isDigCanal(action)) {
        return (
            action.metadata?.canals ??
            action.path.slice(1).map((hexId, index) => canalId(action.path[index], hexId))
        )
    }
    if (isDissolveBarahshum(action) && action.metadata) return [action.metadata.canal]
    return []
}
