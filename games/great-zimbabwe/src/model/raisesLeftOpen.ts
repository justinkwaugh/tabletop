import type { CellId } from '../components/map.js'
import type { HydratedZimbabweGameState, Monument } from './gameState.js'
import { raiseBlock, resourcesOf, Ritual, type GoodsChoice, type Offer } from './ritual.js'
import { cheapestTogether, PLAN_WORK, type RitualOffers } from './ritualPlans.js'

// Sets of other monuments are weighed one by one, so only the highest few are weighed.
const MOST_WEIGHED = 8

type OtherRaise = {
    monument: Monument
    // Its offers before any goods are taken: goods taken only use resources up.
    offers: readonly Offer[]
    // No ritual for it costs less, whatever goods are taken before it.
    leastCost: number
}

// More monuments first, then the higher total of levels: the owner's choice (2026-12-16).
function compareOpen(a: readonly Monument[], b: readonly Monument[]): number {
    const levels = (set: readonly Monument[]) =>
        set.reduce((sum, monument) => sum + monument.level, 0)
    return b.length - a.length || levels(b) - levels(a)
}

export function opensMore(a: readonly Monument[], b: readonly Monument[]): boolean {
    return compareOpen(a, b) < 0
}

export class RaisesLeftOpen {
    private readonly sets: OtherRaise[][]
    private readonly cattle: number
    private readonly costsAfter = new Map<string, number | undefined>()

    constructor(
        private readonly state: HydratedZimbabweGameState,
        private readonly playerId: string,
        private readonly ritual: Ritual,
        monument: Monument
    ) {
        this.cattle = state.cattle(playerId)
        const others = state.monuments.flatMap((other): OtherRaise[] => {
            if (other.cell === monument.cell) return []
            if (raiseBlock(state, playerId, other) !== undefined) return []
            const alone = new Ritual(state, playerId, other, ritual.table)
            const offers = alone.offers()
            if (!alone.cheapest(offers)) return []
            return [
                { monument: other, offers, leastCost: RaisesLeftOpen.leastCostOf(alone, offers) }
            ]
        })
        const weighed = others
            .sort((a, b) => b.monument.level - a.monument.level)
            .slice(0, MOST_WEIGHED)
        this.sets = RaisesLeftOpen.setsBestFirst(weighed)
    }

    private static costOf(goods: readonly Offer[]): number {
        return goods.reduce((sum, offer) => sum + offer.cost, 0)
    }

    private static leastCostOf(ritual: Ritual, offers: readonly Offer[]): number {
        const costs = offers.map((offer) => offer.cost).sort((a, b) => a - b)
        if (ritual.allowsRepeats) return ritual.goodsNeeded * costs[0]
        return costs.slice(0, ritual.goodsNeeded).reduce((sum, cost) => sum + cost, 0)
    }

    private static leastCostOfSet(set: readonly OtherRaise[]): number {
        return set.reduce((sum, raise) => sum + raise.leastCost, 0)
    }

    private static monumentsOf(set: readonly OtherRaise[]): Monument[] {
        return set.map((raise) => raise.monument)
    }

    private static setsBestFirst(others: readonly OtherRaise[]): OtherRaise[][] {
        const sets: OtherRaise[][] = []
        for (let mask = 1; mask < 1 << others.length; mask++) {
            sets.push(others.filter((_, index) => mask & (1 << index)))
        }
        return sets.sort((a, b) =>
            compareOpen(RaisesLeftOpen.monumentsOf(a), RaisesLeftOpen.monumentsOf(b))
        )
    }

    get anyOthers(): boolean {
        return this.sets.length > 0
    }

    leftOpen(goods: readonly Offer[]): Monument[] {
        const open = this.sets.find((set) => this.leavesOpen(set, goods))
        return open ? RaisesLeftOpen.monumentsOf(open) : []
    }

    goodsLeftForIgnoringCattle(goods: readonly Offer[], monuments: readonly Monument[]): boolean {
        const cells = new Set(monuments.map((monument) => monument.cell))
        const set = this.sets.find(
            (each) =>
                each.length === cells.size && each.every((raise) => cells.has(raise.monument.cell))
        )
        return set !== undefined && this.costAfter(set, goods) !== undefined
    }

    // Other goods are taken only to leave a set open that ranks above what the cheapest leave.
    keepingOpen: GoodsChoice = (offers, needs) => {
        const cheapest = this.ritual.cheapest(offers, needs)
        if (!cheapest) return undefined
        const leftByCheapest = this.leftOpen(cheapest)
        for (const set of this.sets) {
            if (!opensMore(RaisesLeftOpen.monumentsOf(set), leftByCheapest)) break
            if (!this.mayLeaveOpen(set, offers)) continue
            const goods = this.ritual.cheapest(offers, needs, (chosen) =>
                this.leavesOpen(set, chosen)
            )
            if (goods) return goods
        }
        return cheapest
    }

    private cattleLeftAfter(goods: readonly Offer[]): number {
        return this.cattle - (RaisesLeftOpen.costOf(goods) - this.ritual.plaqueShare(goods))
    }

    // Each monument alone is quicker to rule out than the set together.
    private leavesOpen(set: readonly OtherRaise[], goods: readonly Offer[]): boolean {
        const left = this.cattleLeftAfter(goods)
        if (RaisesLeftOpen.leastCostOfSet(set) > left) return false
        if (set.length > 1 && set.some((raise) => !this.leavesOpen([raise], goods))) return false
        const cost = this.costAfter(set, goods)
        return cost !== undefined && cost <= left
    }

    // A quick test before searching this ritual's goods one by one for the set.
    private mayLeaveOpen(set: readonly OtherRaise[], offers: readonly Offer[]): boolean {
        const least =
            RaisesLeftOpen.leastCostOf(this.ritual, offers) + RaisesLeftOpen.leastCostOfSet(set)
        if (least > this.cattle) return false
        const together = cheapestTogether(
            [{ ritual: this.ritual, offers }, ...this.ritualsOf(set, this.state.used)],
            PLAN_WORK
        )
        return (
            together.goods !== undefined &&
            together.goods.reduce((sum, goods) => sum + RaisesLeftOpen.costOf(goods), 0) <=
                this.cattle
        )
    }

    private ritualsOf(
        set: readonly OtherRaise[],
        used: Readonly<Record<CellId, number>>
    ): RitualOffers[] {
        return set.map(({ monument, offers }) => {
            const ritual = new Ritual(this.state, this.playerId, monument, this.ritual.table, used)
            const usable = offers.filter((offer) =>
                resourcesOf(offer.good).every((cell) => ritual.usesLeft(cell) > 0)
            )
            return { ritual, offers: usable }
        })
    }

    private costAfter(set: readonly OtherRaise[], goods: readonly Offer[]): number | undefined {
        const cells = goods.flatMap((offer) => resourcesOf(offer.good)).sort()
        const key = `${set.map((raise) => raise.monument.cell).join('|')}/${cells.join('|')}`
        if (this.costsAfter.has(key)) return this.costsAfter.get(key)
        const used: Record<CellId, number> = { ...this.state.used }
        for (const cell of cells) used[cell] = (used[cell] ?? 0) + 1
        const found = cheapestTogether(this.ritualsOf(set, used), PLAN_WORK)
        const cost = found.goods?.reduce((sum, each) => sum + RaisesLeftOpen.costOf(each), 0)
        this.costsAfter.set(key, cost)
        return cost
    }
}
