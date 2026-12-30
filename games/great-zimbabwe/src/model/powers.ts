import * as Type from 'typebox'
import {
    CRAFTSMEN,
    goodFamily,
    resourceKindsOf,
    type CraftsmanType
} from '../components/craftsmen.js'
import { GodId } from '../components/gods.js'
import type { CellId } from '../components/map.js'
import { SpecialistId } from '../components/specialists.js'
import type { Board } from './board.js'
import { listedPrice, siteBlock } from './craftsmen.js'
import type { HydratedZimbabweGameState, Monument } from './gameState.js'
import { plainTable, tableOf, travelGod, type Table } from './range.js'
import {
    Ritual,
    hubFeesOf,
    hubsPassed,
    resourcesOf,
    type GoodDelivery,
    type RitualGood
} from './ritual.js'

export type PowerAtWork = Type.Static<typeof PowerAtWork>
export const PowerAtWork = Type.Object({
    godId: Type.Optional(Type.Enum(GodId)),
    specialistId: Type.Optional(Type.Enum(SpecialistId)),
    playerId: Type.String(),
    // Cattle the card saved or moved, where that says something.
    cattle: Type.Optional(Type.Integer({ minimum: 0 }))
})

function travelPower(
    state: HydratedZimbabweGameState,
    playerId: string,
    monument: Monument,
    goods: readonly RitualGood[],
    deliveries: readonly GoodDelivery[]
): PowerAtWork[] {
    const godId = travelGod(state)
    if (godId === undefined) return []
    const plain = new Ritual(state, playerId, monument, plainTable(state))
    const helped = goods.some((good, index) => {
        const without = plain.delivery(good)
        return !without || hubsPassed(without) > hubsPassed(deliveries[index])
    })
    return helped ? [{ godId, playerId }] : []
}

export function ritualPowers(
    state: HydratedZimbabweGameState,
    playerId: string,
    monument: Monument,
    goods: readonly RitualGood[],
    fromPlaque = 0,
    table: Table = tableOf(state)
): PowerAtWork[] {
    const ritual = new Ritual(state, playerId, monument, table)
    const deliveries = goods.flatMap((good) => ritual.delivery(good) ?? [])
    if (deliveries.length !== goods.length) return []
    const powers: PowerAtWork[] = []
    const mine = (godId: GodId, cattle?: number) =>
        powers.push({ godId, playerId, ...(cattle !== undefined ? { cattle } : {}) })
    const payments = deliveries.flatMap((delivery) => delivery.payments)
    const listed = (cardId: string) => listedPrice(state.technology(cardId))

    if (state.adores(playerId, GodId.Anansi)) {
        const saved = payments.reduce((sum, paid) => sum + listed(paid.cardId) - paid.amount, 0)
        if (saved > 0) mine(GodId.Anansi, saved)
    }
    if (state.adores(playerId, GodId.AjeShaluga)) {
        const free = payments.filter((paid) => paid.amount === 0)
        if (free.length > 0) {
            mine(
                GodId.AjeShaluga,
                free.reduce((sum, paid) => sum + listed(paid.cardId), 0)
            )
        }
    }
    if (state.adores(playerId, GodId.Atete)) {
        const uses = new Map<CellId, number>(Object.entries(state.used))
        for (const cell of goods.flatMap(resourcesOf)) uses.set(cell, (uses.get(cell) ?? 0) + 1)
        if ([...uses.values()].some((count) => count > 1)) mine(GodId.Atete)
    }
    if (state.adores(playerId, GodId.TsuiGoab)) {
        const families = goods.map((good) => goodFamily(state.craftsman(good.craftsmanId).type))
        if (new Set(families).size < families.length) mine(GodId.TsuiGoab)
    }
    if (state.adores(playerId, GodId.AgwuNsi)) {
        const { board } = table
        const kindOf = (cell: CellId) => board.square(cell)?.resource
        const strange = goods.some((good) => {
            const own = state.craftsman(good.craftsmanId).type
            const kinds = resourceKindsOf(own)
            const cells = [good.resourceCell, good.secondResourceCell].flatMap((cell) => cell ?? [])
            if (cells.some((cell) => !kinds.some((kind) => kind === kindOf(cell)))) return true
            if (cells.length === 2 && kindOf(cells[0]) === kindOf(cells[1])) return true
            const input = good.input
            return (
                input !== undefined &&
                CRAFTSMEN[state.craftsman(input.craftsmanId).type].resource !==
                    kindOf(input.resourceCell)
            )
        })
        if (strange) mine(GodId.AgwuNsi)
    }
    if (ritual.goodsNeeded < monument.level) mine(GodId.Tiurakh)
    powers.push(...travelPower(state, playerId, monument, goods, deliveries))
    if (monument.playerId !== playerId) mine(GodId.Yemoja)

    const toOvia = payments.reduce((sum, paid) => sum + paid.toOvia, 0)
    if (toOvia > 0) mine(GodId.Ovia, toOvia)
    const hubFees = hubFeesOf(deliveries)
    const qamata = state.adoredGod(GodId.Qamata)
    if (qamata?.playerId !== undefined && hubFees > 0) {
        powers.push({ godId: GodId.Qamata, playerId: qamata.playerId, cattle: hubFees })
    }
    const ekwensu = state.adoredGod(GodId.Ekwensu)
    if (ekwensu?.playerId !== undefined && fromPlaque > 0) {
        powers.push({ godId: GodId.Ekwensu, playerId: ekwensu.playerId, cattle: fromPlaque })
    }
    return powers
}

export function sitePower(
    state: HydratedZimbabweGameState,
    playerId: string,
    type: CraftsmanType,
    cell: CellId,
    turned: boolean
): PowerAtWork[] {
    const godId = travelGod(state)
    if (godId === undefined) return []
    return siteBlock(state, type, cell, turned, plainTable(state)) === undefined
        ? []
        : [{ godId, playerId }]
}

export function besideMonument(
    state: HydratedZimbabweGameState,
    cell: CellId,
    board: Board
): boolean {
    return board.neighbours(cell).some((square) => state.monumentAt(square.cell) !== undefined)
}
