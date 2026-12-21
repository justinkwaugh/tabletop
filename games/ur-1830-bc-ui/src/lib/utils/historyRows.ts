import type { GameAction } from '@tabletop/common'
import {
    isCollectHarvests,
    isUseHarvest,
    type KingdomId,
    type NationId,
    type PayTributeMetadata
} from '@tabletop/ur-1830-bc'

// What the history's tables show, grouped from the recorded Actions.

// One payee's tribute: a state or a player, with the nations that paid it.
export type TributeRow = {
    playerId?: string
    kingdomId?: KingdomId
    amount: number
    nations: NationId[]
}

export function tributeRows(tributes: PayTributeMetadata['tributes']): TributeRow[] {
    const rows = new Map<string, TributeRow>()
    for (const tribute of tributes) {
        const key = tribute.kingdomId ?? tribute.playerId
        if (key === undefined) continue
        const row = rows.get(key) ?? {
            ...(tribute.playerId !== undefined ? { playerId: tribute.playerId } : {}),
            ...(tribute.kingdomId !== undefined ? { kingdomId: tribute.kingdomId } : {}),
            amount: 0,
            nations: []
        }
        row.amount += tribute.amount
        row.nations.push(tribute.nationId)
        rows.set(key, row)
    }
    return [...rows.values()]
}

export type Payment = { playerId: string; amount: number }

// What a monarch did with a state's harvest: stored it, or shared it out.
export type HarvestUse = {
    store: boolean
    shares: Payment[]
    toTreasury: number
    removed: boolean
}

export type HarvestRow = {
    kingdomId: KingdomId
    amount: number
    actionId?: string
    use?: HarvestUse
}

export type HarvestTable = { collectId: string; owners: Payment[]; rows: HarvestRow[] }

const paid = (payments: readonly Payment[]) =>
    payments.filter((payment) => payment.amount > 0).toSorted((a, b) => b.amount - a.amount)

// The harvest of a rainy season from its Actions: each landowner's total, then each state's
// harvest beside what its monarch did with it. Revolting states share out by themselves.
export function harvestTable(actions: readonly GameAction[]): HarvestTable | undefined {
    const collect = actions.find(isCollectHarvests)
    const metadata = collect?.metadata
    if (!collect || !metadata) return undefined

    const totals = new Map<string, number>()
    for (const income of metadata.owners) {
        totals.set(income.playerId, (totals.get(income.playerId) ?? 0) + income.amount)
    }
    const owners = paid([...totals].map(([playerId, amount]) => ({ playerId, amount })))

    const uses = new Map<KingdomId, { actionId: string; use: HarvestUse }>()
    for (const action of actions) {
        if (!isUseHarvest(action) || !action.metadata) continue
        uses.set(action.metadata.kingdomId, {
            actionId: action.id,
            use: {
                store: action.store,
                shares: paid(action.metadata.shares),
                toTreasury: action.metadata.toTreasury,
                removed: action.removeHexId !== undefined
            }
        })
    }
    for (const distributed of metadata.distributed) {
        uses.set(distributed.kingdomId, {
            actionId: collect.id,
            use: {
                store: false,
                shares: paid(distributed.shares),
                toTreasury: distributed.toTreasury,
                removed: false
            }
        })
    }
    const rows = metadata.harvests
        .filter((harvest) => harvest.amount > 0)
        .map((harvest) => ({ ...harvest, ...uses.get(harvest.kingdomId) }))
    return { collectId: collect.id, owners, rows }
}
