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
    type Era,
    type KingdomId,
    type NationId
} from '@tabletop/ur-1830-bc'
import { areaName, areaNames } from './areas.js'
import { tracedCanals } from './trace.js'

type NameOf = (playerId: string) => string

const kingdom = (kingdomId: KingdomId) => KINGDOMS[kingdomId].name
const nation = (nationId: NationId) => NATIONS[nationId].name
const era = (value: Era) => `era ${ERA_DEFINITIONS[value].name}`
const list = (items: readonly string[]) =>
    items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

// One line for an action, as the scribe would record it; undefined for steps that say nothing.
// Under a heading that already names the actor, `actor` leaves their name out of the line.
export function describeAction(
    action: GameAction,
    nameOf: NameOf,
    { actor }: { actor?: string } = {}
): string | undefined {
    const omitted = actor !== undefined && action.playerId === actor
    const text = scribe(action, nameOf, omitted)
    return text && omitted ? text.charAt(0).toUpperCase() + text.slice(1) : text
}

function scribe(action: GameAction, nameOf: NameOf, omitted: boolean): string | undefined {
    const who = action.playerId ? nameOf(action.playerId) : ''
    const subject = omitted || !who ? '' : `${who} `

    if (isAcquireNation(action)) {
        return `${subject}took ${nation(action.nationId)} by treaty for ${action.metadata?.price ?? 0} SPL`
    }
    if (isOfferForNation(action)) {
        return `${subject}offered ${action.amount} SPL for ${nation(action.nationId)}`
    }
    if (isPassNations(action)) return `${subject}passed`
    if (isBidForNation(action)) return `${subject}bid ${action.amount} SPL`
    if (isDeclineNation(action)) return `${subject}withdrew from the auction`
    if (isSettleNation(action)) {
        const metadata = action.metadata
        if (!metadata) return undefined
        const name = nation(metadata.nationId)
        if (metadata.kind === 'auctionOpened') {
            return metadata.bidderIds
                ? `${list(metadata.bidderIds.map(nameOf))} had offered for ${name}, so it went to auction`
                : `${name} went to auction`
        }
        return metadata.playerId
            ? `${nameOf(metadata.playerId)} acquired ${name} for ${metadata.amount} SPL`
            : undefined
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
        return `${subject}settled ${areaName(action.hexId)}${from}${how}`
    }
    if (isSellLand(action)) {
        const total = action.metadata?.sales.reduce((sum, sale) => sum + sale.price, 0) ?? 0
        return `${subject}sold ${areaNames(action.hexIds)} for ${total} SPL`
    }
    if (isBidPrimogeniture(action)) return `${subject}bid ${action.amount} SPL for primogeniture`
    if (isPassSettlement(action)) return `${subject}passed`
    if (isEndSettlementTurn(action)) return undefined
    if (isEndSettlement(action)) {
        const activated = action.metadata?.activated ?? []
        return activated.length > 0
            ? `${list(activated.map(kingdom))} ${activated.length === 1 ? 'rises' : 'rise'} as a state`
            : undefined
    }

    if (isPayTribute(action)) {
        // Said by who received it: each player or state, what it got, and from which nations.
        const received = new Map<string, { amount: number; nations: string[] }>()
        for (const tribute of action.metadata?.tributes ?? []) {
            const to = tribute.kingdomId
                ? kingdom(tribute.kingdomId)
                : nameOf(tribute.playerId ?? '')
            const entry = received.get(to) ?? { amount: 0, nations: [] }
            entry.amount += tribute.amount
            entry.nations.push(nation(tribute.nationId))
            received.set(to, entry)
        }
        return received.size > 0
            ? `Tribute: ${[...received]
                  .map(([to, entry]) => `${to} ${entry.amount} SPL from ${list(entry.nations)}`)
                  .join('; ')}`
            : undefined
    }
    if (isDigCanal(action)) {
        const canals = tracedCanals(action).length
        const from = areaName(action.path[0])
        const to = areaName(action.path[action.path.length - 1])
        return canals === 1
            ? `${subject}dug a canal between ${from} and ${to}`
            : `${subject}dug ${canals} canals from ${from} to ${to}`
    }
    if (isSkipEridu(action)) return `${subject}left Eridu's diggers idle`
    if (isDissolveBarahshum(action))
        return `${subject}dissolved Barahshum for a canal to ${areaName(action.hexId)}`
    if (isKeepBarahshum(action)) return undefined
    if (isBuyCard(action)) {
        const metadata = action.metadata
        const price = metadata ? ` (${era(metadata.era)}, ${metadata.price} SPL)` : ''
        if (action.use === 'crew') return `${subject}hired a digging crew${price}`
        const what = action.use === 'pump' ? 'a pump' : 'a reservoir'
        const where = action.hexId ? ` on ${areaName(action.hexId)}` : ''
        if (metadata?.requested) return `${subject}asked to build ${what}${where}`
        return `${subject}built ${what}${where}${price}`
    }
    if (isDissolveCalah(action)) {
        return `${subject}dissolved Calah for a ${action.kind} on ${areaName(action.hexId)}`
    }
    if (isProposeAssimilation(action)) {
        return action.metadata?.requested
            ? `${subject}offered ${action.price} SPL to assimilate ${nation(action.nationId)}`
            : `${subject}assimilated ${nation(action.nationId)} for ${action.price} SPL`
    }
    if (isAnswerRequest(action)) return `${subject}${action.accept ? 'agreed' : 'refused'}`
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
        return `${subject}sent on the water at ${areaName(action.hexId)}: ${parts.length > 0 ? list(parts) : 'none used'}`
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
            ? `${subject}stored ${kingdom(metadata.kingdomId)}'s ${metadata.amount} SPL in the treasury`
            : `${subject}shared ${kingdom(metadata.kingdomId)}'s ${metadata.amount} SPL among the landowners`
    }
    if (isRaisePrices(action)) {
        const rises = action.metadata?.rises.filter((rise) => rise.to !== rise.from) ?? []
        return rises.length > 0
            ? `Land prices rose: ${rises.map((rise) => `${rise.type} ${rise.to}`).join(', ')}`
            : undefined
    }
    return undefined
}
