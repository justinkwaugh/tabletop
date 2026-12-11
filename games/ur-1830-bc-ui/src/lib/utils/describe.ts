import type { GameAction } from '@tabletop/common'
import {
    ERA_DEFINITIONS,
    KINGDOMS,
    NATIONS,
    isAcquireNation,
    isAnswerRequest,
    isBidForNation,
    isBidPrimogeniture,
    isBuyCard,
    isBuyLand,
    isCollectHarvests,
    isDeclineNation,
    isDigCanal,
    isDissolveBarahshum,
    isDissolveCalah,
    isDistributeWater,
    isEndPassRound,
    isEndSettlement,
    isEndSettlementTurn,
    isEndStateTurn,
    isFlowWater,
    isGrantPrimogeniture,
    isKeepBarahshum,
    isOfferForNation,
    isPassNations,
    isPassSettlement,
    isPayTribute,
    isProposeAssimilation,
    isRaisePrices,
    isRevolt,
    isSellLand,
    isSettleNation,
    isSkipEridu,
    isUseDer,
    isUseHarvest,
    priceAt,
    type Era,
    type KingdomId,
    type NationId
} from '@tabletop/ur-1830-bc'
import { areaName, areaNames, statesOf } from './areas.js'

type NameOf = (playerId: string) => string

const kingdom = (kingdomId: KingdomId) => KINGDOMS[kingdomId].name
const nation = (nationId: NationId) => NATIONS[nationId].name
const era = (value: Era) => `era ${ERA_DEFINITIONS[value].name}`
const list = (items: readonly string[]) =>
    items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

// One line for an action, as the scribe would record it; undefined for steps that say nothing.
export function describeAction(action: GameAction, nameOf: NameOf): string | undefined {
    const who = action.playerId ? nameOf(action.playerId) : ''

    if (isAcquireNation(action)) {
        return `${who} took ${nation(action.nationId)} by treaty for ${action.metadata?.price ?? 0} SPL`
    }
    if (isOfferForNation(action)) {
        return `${who} offered ${action.amount} SPL for ${nation(action.nationId)}`
    }
    if (isPassNations(action)) return `${who} passed`
    if (isBidForNation(action)) return `${who} bid ${action.amount} SPL`
    if (isDeclineNation(action)) return `${who} withdrew from the auction`
    if (isSettleNation(action)) {
        const metadata = action.metadata
        if (!metadata) return undefined
        const name = nation(metadata.nationId)
        if (metadata.kind === 'auctionOpened') {
            return `${list((metadata.bidderIds ?? []).map(nameOf))} offered the same for ${name}: an auction`
        }
        return `${nameOf(metadata.playerId ?? '')} acquired ${name} for ${metadata.amount} SPL`
    }
    if (isEndPassRound(action)) {
        const metadata = action.metadata
        if (!metadata) return undefined
        if (metadata.kind === 'ashurCheaper')
            return `Everyone passed: Ashur now costs ${metadata.price} SPL`
        if (metadata.kind === 'ashurFree') {
            return `Everyone passed: ${nameOf(metadata.playerId ?? '')} receives Ashur for nothing`
        }
        return `Everyone passed: the nations pay tribute`
    }
    if (isGrantPrimogeniture(action)) {
        return action.metadata
            ? `${nameOf(action.metadata.playerId)} holds primogeniture`
            : undefined
    }

    if (isBuyLand(action) || isUseDer(action)) {
        const price = action.metadata?.price ?? 0
        const how = isUseDer(action) ? ' using Der' : price > 0 ? ` for ${price} SPL` : ''
        const from = action.metadata?.previousOwnerId
            ? ` from ${nameOf(action.metadata.previousOwnerId)}`
            : ''
        return `${who} settled ${areaName(action.hexId)}${from}${how}`
    }
    if (isSellLand(action)) {
        const total = action.metadata?.sales.reduce((sum, sale) => sum + sale.price, 0) ?? 0
        return `${who} sold ${areaNames(action.hexIds)} for ${total} SPL`
    }
    if (isBidPrimogeniture(action)) return `${who} bid ${action.amount} SPL for primogeniture`
    if (isPassSettlement(action)) return `${who} passed`
    if (isEndSettlementTurn(action)) return undefined
    if (isEndSettlement(action)) {
        const activated = action.metadata?.activated ?? []
        return activated.length > 0
            ? `${list(activated.map(kingdom))} ${activated.length === 1 ? 'rises' : 'rise'} as a state`
            : undefined
    }

    if (isPayTribute(action)) {
        const tributes = action.metadata?.tributes ?? []
        return tributes.length > 0
            ? tributes
                  .map(
                      (tribute) =>
                          `${nation(tribute.nationId)} paid ${tribute.amount} SPL to ${
                              tribute.kingdomId
                                  ? kingdom(tribute.kingdomId)
                                  : nameOf(tribute.playerId ?? '')
                          }`
                  )
                  .join('; ')
            : undefined
    }
    if (isDigCanal(action)) {
        const canals = action.metadata?.canals.length ?? action.path.length - 1
        return `${who} dug ${canals} canal${canals === 1 ? '' : 's'} in ${statesOf(action.path)}`
    }
    if (isSkipEridu(action)) return `${who} left Eridu's diggers idle`
    if (isDissolveBarahshum(action))
        return `${who} dissolved Barahshum for a canal to ${areaName(action.hexId)}`
    if (isKeepBarahshum(action)) return undefined
    if (isBuyCard(action)) {
        const metadata = action.metadata
        const price = metadata ? ` (${era(metadata.era)}, ${metadata.price} SPL)` : ''
        if (action.use === 'crew') return `${who} hired a digging crew${price}`
        const what = action.use === 'pump' ? 'a pump' : 'a reservoir'
        const where = action.hexId ? ` on ${areaName(action.hexId)}` : ''
        if (metadata?.requested) return `${who} asked to build ${what}${where}`
        return `${who} built ${what}${where}${price}`
    }
    if (isDissolveCalah(action)) {
        return `${who} dissolved Calah for a ${action.kind} on ${areaName(action.hexId)}`
    }
    if (isProposeAssimilation(action)) {
        return action.metadata?.requested
            ? `${who} offered ${action.price} SPL to assimilate ${nation(action.nationId)}`
            : `${who} assimilated ${nation(action.nationId)} for ${action.price} SPL`
    }
    if (isAnswerRequest(action)) return `${who} ${action.accept ? 'agreed' : 'refused'}`
    if (isEndStateTurn(action)) return undefined
    if (isRevolt(action)) {
        return action.metadata
            ? `${kingdom(action.metadata.kingdomId)} fell to revolution`
            : undefined
    }

    if (isFlowWater(action)) {
        return action.metadata?.started ? 'The rains come' : undefined
    }
    if (isDistributeWater(action)) {
        const forwarded = action.forward.reduce((sum, entry) => sum + entry.amount, 0)
        const parts = [
            action.irrigate.length > 0 ? `irrigated ${areaNames(action.irrigate)}` : undefined,
            forwarded > 0 ? `pumped ${forwarded} on` : undefined
        ].filter((part) => part !== undefined)
        return `${who} sent on the water at ${areaName(action.hexId)}: ${parts.length > 0 ? list(parts) : 'none used'}`
    }
    if (isCollectHarvests(action)) {
        const harvests = action.metadata?.harvests ?? []
        return harvests.length > 0
            ? `Harvest: ${harvests.map((harvest) => `${kingdom(harvest.kingdomId)} ${harvest.amount}`).join(', ')} SPL`
            : 'No harvest'
    }
    if (isUseHarvest(action)) {
        const metadata = action.metadata
        if (!metadata) return undefined
        return action.store
            ? `${who} stored ${kingdom(metadata.kingdomId)}'s ${metadata.amount} SPL in the treasury`
            : `${who} shared ${kingdom(metadata.kingdomId)}'s ${metadata.amount} SPL among the landowners`
    }
    if (isRaisePrices(action)) {
        const rises = action.metadata?.rises.filter((rise) => rise.to !== rise.from) ?? []
        return rises.length > 0
            ? `Land prices rose: ${rises.map((rise) => `${rise.type} ${priceAt(rise.to)}`).join(', ')}`
            : undefined
    }
    return undefined
}
