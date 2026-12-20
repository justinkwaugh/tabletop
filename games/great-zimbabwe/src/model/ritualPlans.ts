import { assertExists } from '@tabletop/common'
import { goodFamily } from '../components/craftsmen.js'
import { GodId } from '../components/gods.js'
import type { CellId } from '../components/map.js'
import { MAX_MONUMENT_LEVEL } from '../components/setup.js'
import type { HydratedZimbabweGameState, Monument } from './gameState.js'
import { tableOnTurnOf, type Table } from './range.js'
import { Ritual, resourcesOf, type Offer } from './ritual.js'

type Sum = { lost: number; cost: number }

function cellsNeeded(offer: Offer): CellId[] {
    return resourcesOf(offer.good)
}

// The goods one craftsman makes for a ritual, from one primary craftsman if it works on another's
// good. They cost the same whatever resources they are made from, so the search chooses among
// makers and only asks whether resources can be found for them all: one from each list of
// `needs`, which stand in the order a good names its resources.
type Maker = Sum & {
    family: string
    needs: CellId[][]
    goods: Map<string, Offer>
    signature: string
}

type Prepared = {
    ritual: Ritual
    makers: Maker[]
    leastCostFrom: number[]
    // Every resource any of the ritual's goods could be made from.
    reach: CellId[]
}

type Found = Sum & { chosen: Offer[][] }

function improves(lost: number, cost: number, best: Sum): boolean {
    return lost < best.lost || (lost === best.lost && cost < best.cost)
}

function makerOf(offers: readonly Offer[]): Maker {
    const [first] = offers
    const needs = cellsNeeded(first).map((_, at) => [
        ...new Set(offers.map((offer) => cellsNeeded(offer)[at]))
    ])
    return {
        family: goodFamily(first.type),
        lost: first.lost,
        cost: first.cost,
        needs,
        goods: new Map(offers.map((offer) => [cellsNeeded(offer).join(), offer])),
        signature: needs.map((cells) => [...cells].sort().join()).join('/')
    }
}

// A craftsman's goods are made from any one resource of each list, except where two resources
// must differ in kind: those goods are kept apart, each a maker with nothing to choose.
function makersOf(offers: readonly Offer[]): Maker[] {
    const together = makerOf(offers)
    const combinations = together.needs.reduce((count, cells) => count * cells.length, 1)
    return combinations === offers.length ? [together] : offers.map((offer) => makerOf([offer]))
}

// Whether every way to find resources for `other` finds them for `maker` too: each of its needs
// may take all that a need of `other`'s may, a different one for each.
function needsNoMore(maker: Maker, other: Maker, from = 0, taken: number[] = []): boolean {
    if (from === maker.needs.length) return true
    return other.needs.some((cells, at) => {
        if (taken.includes(at)) return false
        const open = new Set(maker.needs[from])
        return (
            cells.every((cell) => open.has(cell)) &&
            needsNoMore(maker, other, from + 1, [...taken, at])
        )
    })
}

// Makers in order of what they lose and cost, without those that never serve: a maker of the
// same family that comes no later in that order and needs no more stands in for them in any plan.
function worthTaking(makers: readonly Maker[]): Maker[] {
    const ordered = [...makers].sort((a, b) => a.lost - b.lost || a.cost - b.cost)
    const kept: Maker[] = []
    for (const maker of ordered) {
        const beaten = kept.some(
            (better) => better.family === maker.family && needsNoMore(better, maker)
        )
        if (!beaten) kept.push(maker)
    }
    return kept
}

function prepare(ritual: Ritual, offers: readonly Offer[]): Prepared {
    const byCraftsmen = new Map<string, Offer[]>()
    for (const offer of offers) {
        const key = `${offer.good.craftsmanId}/${offer.good.input?.craftsmanId ?? ''}`
        const held = byCraftsmen.get(key)
        if (held) held.push(offer)
        else byCraftsmen.set(key, [offer])
    }
    const makers = worthTaking([...byCraftsmen.values()].flatMap(makersOf))
    const leastCostFrom = new Array<number>(makers.length + 1).fill(Infinity)
    for (let index = makers.length - 1; index >= 0; index--) {
        leastCostFrom[index] = Math.min(makers[index].cost, leastCostFrom[index + 1])
    }
    const reach = [...new Set(makers.flatMap((maker) => maker.needs.flat()))]
    return { ritual, makers, leastCostFrom, reach }
}

// Needs matched to resources, each need to one resource it may take and no resource to more
// needs than it may serve. A need is added by moving the others along an augmenting path, so
// when none is found there is no way to meet them all.
class Matching {
    private readonly needs: { cells: readonly CellId[]; at?: CellId }[] = []
    private readonly served = new Map<CellId, number[]>()

    constructor(private readonly usesLeft: (cell: CellId) => number) {}

    get size(): number {
        return this.needs.length
    }

    cellOf(need: number): CellId | undefined {
        return this.needs[need].at
    }

    private move(need: number, cell: CellId) {
        this.leave(need)
        this.needs[need].at = cell
        const served = this.served.get(cell)
        if (served) served.push(need)
        else this.served.set(cell, [need])
    }

    private leave(need: number) {
        const { at } = this.needs[need]
        if (at === undefined) return
        const served = this.served.get(at) ?? []
        served.splice(served.indexOf(need), 1)
        this.needs[need].at = undefined
    }

    private place(need: number, seen: Set<CellId>): boolean {
        for (const cell of this.needs[need].cells) {
            if (seen.has(cell)) continue
            seen.add(cell)
            const served = this.served.get(cell) ?? []
            if (served.length < this.usesLeft(cell)) {
                this.move(need, cell)
                return true
            }
            for (const other of [...served]) {
                if (!this.place(other, seen)) continue
                this.move(need, cell)
                return true
            }
        }
        return false
    }

    add(cells: readonly CellId[]): boolean {
        this.needs.push({ cells })
        if (this.place(this.needs.length - 1, new Set())) return true
        this.needs.pop()
        return false
    }

    addAll(needs: readonly (readonly CellId[])[]): boolean {
        const before = this.size
        for (const cells of needs) {
            if (this.add(cells)) continue
            this.shrinkTo(before)
            return false
        }
        return true
    }

    shrinkTo(size: number) {
        while (this.needs.length > size) {
            this.leave(this.needs.length - 1)
            this.needs.pop()
        }
    }

    // Whether these needs could be met as well, without keeping them.
    couldAdd(needs: readonly (readonly CellId[])[]): boolean {
        const before = this.size
        const fits = this.addAll(needs)
        this.shrinkTo(before)
        return fits
    }
}

type Searched = {
    best?: Found
    // False when the work allowed ran out before every branch was seen.
    settled: boolean
}

// A branch and bound over the makers of each ritual in turn. `after[at]` is the least the
// rituals behind ritual `at` can lose and cost, each with the map to itself, which bounds
// every branch. A branch also ends as soon as its makers cannot all find resources, or the
// goods still to choose cannot each find one more. `work` is how many makers it may try.
function search(rituals: readonly Prepared[], after: readonly Sum[], work: number): Searched {
    const [first] = rituals
    if (!first) return { best: { chosen: [], lost: 0, cost: 0 }, settled: true }
    const matching = new Matching((cell) => first.ritual.usesLeft(cell))
    let best: Found | undefined
    let workLeft = work
    let ranOut = false
    const taken: { maker: Maker; firstNeed: number }[] = []
    const starts: number[] = [0]
    // Makers taken for the rituals so far that leave no way to finish the rest, by what they
    // need: nothing else about them matters to the rituals behind.
    const deadEnds = new Set<string>()

    const goodsTaken = (): Offer[] =>
        taken.map(({ maker, firstNeed }) => {
            const cells = maker.needs.map((_, at) => matching.cellOf(firstNeed + at))
            const offer = maker.goods.get(cells.join())
            assertExists(offer, 'A maker has a good for the resources matched to it')
            return offer
        })

    const stillToFind = (at: number, missing: number): CellId[][] => [
        ...new Array<CellId[]>(missing).fill(rituals[at].reach),
        ...rituals
            .slice(at + 1)
            .flatMap((later) => new Array<CellId[]>(later.ritual.goodsNeeded).fill(later.reach))
    ]

    // Answers whether the branch may hold a plan: false only when it was searched through and
    // has none, whatever the cost.
    const visit = (at: number, from: number, held: number, lost: number, cost: number): boolean => {
        if (at === rituals.length) {
            if (!best || improves(lost, cost, best)) {
                const goods = goodsTaken()
                best = {
                    chosen: rituals.map((_, index) =>
                        goods.slice(starts[index], starts[index + 1])
                    ),
                    lost,
                    cost
                }
            }
            return true
        }
        const { ritual, makers, leastCostFrom } = rituals[at]
        const missing = ritual.goodsNeeded - held
        if (missing === 0) {
            starts[at + 1] = taken.length
            const reached = `${at + 1}|${taken
                .map((each) => each.maker.signature)
                .sort()
                .join('|')}`
            if (deadEnds.has(reached)) return false
            const open = visit(at + 1, 0, 0, lost, cost)
            if (!open) deadEnds.add(reached)
            return open
        }
        const repeats = ritual.allowsRepeats
        if (from >= makers.length || (!repeats && from + missing > makers.length)) return false
        if (best) {
            let leastLost = lost + after[at].lost
            for (let count = 0; count < missing; count++) {
                leastLost += makers[repeats ? from : from + count].lost
            }
            const leastCost = cost + after[at].cost + missing * leastCostFrom[from]
            if (!improves(leastLost, leastCost, best)) return true
        }
        let open = false
        for (let index = from; index < makers.length; index++) {
            if (workLeft <= 0) {
                ranOut = true
                return true
            }
            const maker = makers[index]
            const mine = taken.slice(starts[at])
            if (!repeats && mine.some((other) => other.maker.family === maker.family)) continue
            workLeft -= 1
            const firstNeed = matching.size
            if (!matching.addAll(maker.needs)) continue
            if (matching.couldAdd(stillToFind(at, missing - 1))) {
                taken.push({ maker, firstNeed })
                const next = repeats ? index : index + 1
                if (visit(at, next, held + 1, lost + maker.lost, cost + maker.cost)) open = true
                taken.pop()
            }
            matching.shrinkTo(firstNeed)
        }
        return open
    }
    visit(0, 0, 0, 0, 0)
    return { best, settled: !ranOut }
}

export type RitualOffers = { ritual: Ritual; offers: readonly Offer[] }

// Makers a search may try before it stops with the best it has: a plan stays quick to look at
// however many monuments and craftsmen it takes in.
export const PLAN_WORK = 20_000

export type RitualsTogether = {
    // A list for each ritual in the order given. Missing when no goods serve them all, or none
    // were found in the work allowed.
    goods?: Offer[][]
    // Whether the search went through: the goods are then the cheapest, or there are none.
    settled: boolean
}

// The goods of several rituals of one player's turn that together lose the least cattle for
// good and then cost the least. No resource serves more often than it may across all of them.
// Whether the player holds the cattle is not asked.
export function cheapestTogether(
    rituals: readonly RitualOffers[],
    work = PLAN_WORK
): RitualsTogether {
    const prepared = rituals.map(({ ritual, offers }) => prepare(ritual, offers))
    const alone: Sum[] = []
    for (const each of prepared) {
        const { best } = search([each], [{ lost: 0, cost: 0 }], Infinity)
        if (!best) return { settled: true }
        alone.push(best)
    }
    const after: Sum[] = prepared.map(() => ({ lost: 0, cost: 0 }))
    for (let at = prepared.length - 2; at >= 0; at--) {
        after[at] = {
            lost: after[at + 1].lost + alone[at + 1].lost,
            cost: after[at + 1].cost + alone[at + 1].cost
        }
    }
    const { best, settled } = search(prepared, after, work)
    return { ...(best ? { goods: best.chosen } : {}), settled }
}

// The monuments a player could raise on a turn of their own, whoever plays now.
export function plannableMonuments(state: HydratedZimbabweGameState, playerId: string): Monument[] {
    const any = state.adores(playerId, GodId.Yemoja)
    return state.monuments.filter(
        (monument) => (any || monument.playerId === playerId) && monument.level < MAX_MONUMENT_LEVEL
    )
}

export enum PlanBlock {
    // No ritual raises the monument, even with the map to itself.
    NoRitual = 'noRitual',
    // The monuments planned before it use what its ritual needs.
    NotWithTheOthers = 'notWithTheOthers',
    // No goods were found for it beside the others in the work allowed, and there may be some.
    NotFound = 'notFound'
}

export type PlannedRaise = {
    monument: Monument
    goodsNeeded: number
    goods?: Offer[]
    block?: PlanBlock
}

export type RaisePlan = {
    raises: PlannedRaise[]
    // The map as it travels on the player's own turn.
    table: Table
    // False when the search stopped early: the goods serve, and cheaper ones may exist.
    cheapest: boolean
}

export type PlanOptions = {
    // Leaves offers out, as when another player may take a resource first.
    allows?: (offer: Offer) => boolean
    // The turn planned for is in the round after this one, when every resource serves again.
    nextRound?: boolean
    work?: number
}

// What raising these monuments on one turn of the player's would take, as the map stands and
// as it travels on that turn. A monument that cannot be raised with those before it is left
// out of the count and says why.
export function planRaises(
    state: HydratedZimbabweGameState,
    playerId: string,
    cells: readonly CellId[],
    { allows = () => true, nextRound = false, work = PLAN_WORK }: PlanOptions = {}
): RaisePlan {
    const table = tableOnTurnOf(state, playerId)
    const used = nextRound ? {} : state.used
    const open = new Set(plannableMonuments(state, playerId).map((monument) => monument.cell))
    const raises: PlannedRaise[] = []
    const possible: { raise: PlannedRaise; rite: RitualOffers }[] = []
    for (const cell of cells) {
        const monument = state.monumentAt(cell)
        if (!monument || !open.has(cell)) continue
        const ritual = new Ritual(state, playerId, monument, table, used)
        const rite = { ritual, offers: ritual.offers().filter(allows) }
        const raise: PlannedRaise = { monument, goodsNeeded: ritual.goodsNeeded }
        raises.push(raise)
        if (cheapestTogether([rite], Infinity).goods) possible.push({ raise, rite })
        else raise.block = PlanBlock.NoRitual
    }
    let kept = possible
    let found = cheapestTogether(
        possible.map((each) => each.rite),
        work
    )
    if (!found.goods) {
        kept = []
        found = { goods: [], settled: true }
        for (const each of possible) {
            const withIt = [...kept, each]
            const together = cheapestTogether(
                withIt.map((one) => one.rite),
                work
            )
            if (together.goods) {
                kept = withIt
                found = together
            } else {
                each.raise.block = together.settled
                    ? PlanBlock.NotWithTheOthers
                    : PlanBlock.NotFound
            }
        }
    }
    kept.forEach((each, index) => (each.raise.goods = found.goods?.[index]))
    return { raises, table, cheapest: found.settled }
}
