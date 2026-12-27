import * as Type from 'typebox'
import { Good, Goods, countIn, mergeGoods, totalIn, type GoodAmount } from '../components/goods.js'
import type { Ingredient } from '../components/recipes.js'
import { crewAt, joinedBanks, type Muster } from './access.js'
import type { HydratedRoadsAndBoatsGameState } from './gameState.js'
import type { Land, PlaceId } from './land.js'
import { holds, plain, takeGoods, type Stack } from './stacks.js'
import type { Transporter } from './transporter.js'

type State = HydratedRoadsAndBoatsGameState

export type HolderId = Type.Static<typeof HolderId>
export const HolderId = Type.String()

// More than all transporters of a player and all banks of a tile together.
export const MOST_PARTS = 24

export type Payment = Type.Static<typeof Payment>
export const Payment = Type.Array(Type.Object({ from: HolderId, goods: Goods }), {
    maxItems: MOST_PARTS
})

export function isPlaceHolder(holder: HolderId): boolean {
    return holder.includes('/')
}

export function paidGoods(payment: Payment): Goods {
    return mergeGoods(...payment.map(({ goods }) => goods))
}

export type Source = { readonly from: HolderId; readonly goods: Goods }

export function sourcesAt(
    state: State,
    playerId: string,
    place: PlaceId,
    land: Land = state.land(),
    muster: Muster = crewAt
): Source[] {
    const crew = muster(state, playerId, place, land)
    if (crew.length === 0) return []
    const ground = groundWithin(state, crew, place, land)
    return [
        ...ground.map((from) => ({ from, goods: plain(state.goodsAt(from)) })),
        ...crew.map(({ id, cargo }) => ({ from: id, goods: plain(cargo) }))
    ].filter(({ goods }) => goods.length > 0)
}

function groundWithin(
    state: State,
    crew: readonly Transporter[],
    place: PlaceId,
    land: Land
): PlaceId[] {
    const ferried = crew.flatMap((transporter) =>
        land.isRiver(transporter.place)
            ? land.water(transporter.place).banks.flatMap((bank) => joinedBanks(state, bank, land))
            : []
    )
    return [...new Set([...joinedBanks(state, place, land), ...ferried])]
}

export function paymentProblem(
    state: State,
    playerId: string,
    place: PlaceId,
    payment: Payment,
    land: Land = state.land(),
    muster: Muster = crewAt
): string | undefined {
    const sources = sourcesAt(state, playerId, place, land, muster)
    const holders = new Set(payment.map(({ from }) => from))
    if (holders.size !== payment.length) return 'Each holder pays once'
    const short = payment.some(({ from, goods }) => {
        const source = sources.find((candidate) => candidate.from === from)
        return source === undefined || !holds(source.goods, goods)
    })
    return short ? 'Those goods are not at hand' : undefined
}

export function pay(state: State, payment: Payment): Stack[] {
    return payment.flatMap(({ from, goods }) =>
        isPlaceHolder(from)
            ? state.pickUp(from, goods)
            : takeGoods(state.transporter(from).cargo, goods)
    )
}

export function asIngredients(cost: readonly GoodAmount[]): Ingredient[] {
    return cost.map(({ good, count }) => ({ goods: [good], count }))
}

export function meetsIngredients(
    goods: readonly GoodAmount[],
    ingredients: readonly Ingredient[],
    times = 1
): boolean {
    const needed = ingredients.reduce((sum, { count }) => sum + count * times, 0)
    return (
        totalIn(goods) === needed &&
        ingredients.every(
            (ingredient) =>
                ingredient.goods.reduce((sum, good) => sum + countIn(goods, good), 0) ===
                ingredient.count * times
        )
    )
}

export function timesCovered(
    goods: readonly GoodAmount[],
    ingredients: readonly Ingredient[]
): number {
    return Math.min(
        ...ingredients.map(({ goods: options, count }) =>
            Math.floor(options.reduce((sum, good) => sum + countIn(goods, good), 0) / count)
        )
    )
}

export function lessGood(from: Goods, good: Good, count: number): Goods {
    return from.flatMap((amount) => {
        if (amount.good !== good) return [amount]
        const left = amount.count - count
        return left > 0 ? [{ good, count: left }] : []
    })
}

export function suggestPayment(
    sources: readonly Source[],
    ingredients: readonly Ingredient[],
    times = 1
): Payment | undefined {
    const left = sources.map(({ from, goods }) => ({ from, goods }))
    const payment: Payment = []
    for (const { goods, count } of ingredients) {
        let missing = count * times
        for (const good of goods.toReversed()) {
            for (const source of left) {
                const part = Math.min(missing, countIn(source.goods, good))
                if (part === 0) continue
                source.goods = lessGood(source.goods, good, part)
                payment.push({ from: source.from, goods: [{ good, count: part }] })
                missing -= part
            }
        }
        if (missing > 0) return undefined
    }
    return joinPayment(payment)
}

export function joinPayment(payment: Payment): Payment {
    const holders = [...new Set(payment.map(({ from }) => from))]
    return holders.map((from) => ({
        from,
        goods: mergeGoods(...payment.filter((part) => part.from === from).map((part) => part.goods))
    }))
}
