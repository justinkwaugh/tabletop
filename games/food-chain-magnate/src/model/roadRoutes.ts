import { assert, assertExists, type Point } from '@tabletop/common'
import { cellKey, type CellKey } from '../components/map.js'
import type { Board, DrinkSource } from './board.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import { entrancesOf } from './reach.js'
import { sourcesAlong } from './supplies.js'

export type RouteOption = { from: Point; route: Point[]; sources: DrinkSource[] }

type Start = { cost: number; from: Point }

// A stretch to the road square numbered `to`: driving it adds `into` to the borders crossed and
// driving it the other way `back`, of which `border` is the tile border between the two squares.
type Stretch = { to: number; into: number; back: number; border: number }

type RoadNet = {
    squares: Point[]
    stretches: Stretch[][]
    // What arriving on each square adds to the borders crossed, whichever way it is reached.
    tolls: number[]
    // The drink sources beside each square, one bit each.
    passes: number[]
    starts: Map<number, Start>
}

// A collection is kept as the bits of its sources, in a number the search can also key by.
const MOST_SOURCES = 30
const NOWHERE = -1
const UNTOUCHED = -1

// The roads a buyer can reach within range. A stretch too far for any route to drive is left out.
function roadNet(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number
): RoadNet {
    const numbers = new Map<CellKey, number>()
    const squares: Point[] = []
    const reached: number[] = []
    const numbered = (cell: Point): number => {
        const known = numbers.get(cellKey(cell))
        if (known !== undefined) return known
        numbers.set(cellKey(cell), squares.length)
        reached.push(Number.POSITIVE_INFINITY)
        return squares.push(cell) - 1
    }
    const starts = new Map<number, Start>()
    for (const entrance of entrancesOf(state, board, playerId, true)) {
        for (const road of board.roadsBeside(entrance)) {
            const cost = board.crossing(entrance, road)
            if (cost > range) continue
            const square = numbered(road)
            if (cost >= reached[square]) continue
            reached[square] = cost
            starts.set(square, { cost, from: entrance })
        }
    }
    const queue = [...starts.keys()]
    for (let head = 0; head < queue.length; head++) {
        const from = queue[head]
        for (const next of board.roadLinks(squares[from])) {
            const cost = reached[from] + board.crossing(squares[from], next)
            if (cost > range) continue
            const to = numbered(next)
            if (cost >= reached[to]) continue
            reached[to] = cost
            queue.push(to)
        }
    }
    assert(
        board.drinkSources.length <= MOST_SOURCES,
        `The route search tells at most ${MOST_SOURCES} drink sources apart`
    )
    const sourceBits = new Map<CellKey, number>(
        board.drinkSources.map((source, bit) => [cellKey(source.cell), 1 << bit])
    )
    const tolls = squares.map((cell) => board.crossing(cell, cell))
    const stretches = squares.map((cell, from) =>
        board.roadLinks(cell).flatMap((next): Stretch[] => {
            const to = numbers.get(cellKey(next))
            if (to === undefined) return []
            const into = board.crossing(cell, next)
            const back = board.crossing(next, cell)
            if (reached[from] + into > range && reached[to] + back > range) return []
            assert(into - tolls[to] === back - tolls[from], 'A border counts the same both ways')
            return [{ to, into, back, border: into - tolls[to] }]
        })
    )
    const passes = squares.map((cell) =>
        board
            .neighbors(cell)
            .reduce((bits, neighbor) => bits | (sourceBits.get(cellKey(neighbor)) ?? 0), 0)
    )
    return { squares, stretches, tolls, passes, starts }
}

type Drive = { length: number; squares: () => number[] }
// The shortest drive found for each collection, by the bits of its sources.
type Drives = Map<number, Drive>
type Onward = (square: number, via: number, left: number) => Drives

function keepShorter(drives: Drives, passed: number, length: number, squares: () => number[]) {
    const known = drives.get(passed)
    if (!known || length < known.length) drives.set(passed, { length, squares })
}

type Step = { start: number } | { from: number; to: number }

// A choice among the stretches decided so far, as far as the stretches still to decide depend
// on it. A slot holds UNTOUCHED, or for a square that chosen stretches meet: the group of
// squares they join it to, the least borders a route ending there must have crossed, and
// whether they are odd in number, as (group * (budget + 2) + least) * 2 + odd.
type Draft = {
    slots: number[]
    started: boolean
    ended: boolean
    // The borders the finished route must have crossed, at least and at most.
    least: number
    most: number
    crossed: number
    passed: number
    length: number
    before?: Draft
    step?: Step
    beyond?: { bridgehead: number; passed: number }
    key: string
}

type Plan = { order: number[]; placeOf: number[]; leaving: number[][]; width: number; load: number }

// The collections of the routes through one block of roads that loop.
//
// A route is a set of stretches in one piece whose only squares with an odd number of them are
// its two ends, and its borders, its sources and whether it may end where it does are the same
// in whatever order it drives them (Euler). So the search chooses stretches instead of driving
// them: square by square it takes or leaves each stretch to the squares before, and keeps of a
// choice only what the squares with stretches still undecided show of it. Two choices alike in
// that are completed by the same stretches into routes with the same collection, so one stands
// for both, and the count of drafts follows how many squares are open at once, not how many
// loops the roads close.
class BlockSearch {
    // The squares of the search by their numbers in the net: those of the block within reach,
    // then the first square over each bridge out of it.
    private readonly squares: number[] = []
    private readonly inside: number
    private readonly lanes: Stretch[][] = []
    private readonly tolls: number[]
    private readonly passes: number[]
    private readonly startCosts: (number | undefined)[]
    private readonly plan: Plan
    private readonly apart: number[][]
    private readonly fromStart: number[]
    private readonly bars: number
    private readonly slotOf: number[]
    private readonly squareAt: number[]
    // What a slot's `least` would be for a square no chosen stretch meets yet.
    private readonly idle: number[]
    private readonly freeSlots: number[]
    private readonly drafts = new Map<string, Draft>()
    private readonly found: Drives = new Map()
    private startsLeft: number
    private sizeAfterPrune = 1

    // `starts` gives what it costs to start on each square a route may start on, `via` the
    // square the buyer came from over a bridge, `budget` the borders the route may cross.
    constructor(
        net: RoadNet,
        blockOf: number[],
        starts: Map<number, number>,
        via: number,
        private readonly budget: number,
        private readonly onward: Onward
    ) {
        const [first] = starts.keys()
        assertExists(first, 'A route starts somewhere')
        const home = blockOf[first]
        const reach = new Map(starts)
        const reached = (square: number) => reach.get(square) ?? Number.POSITIVE_INFINITY
        const queue = [...starts.keys()]
        for (let head = 0; head < queue.length; head++) {
            for (const stretch of net.stretches[queue[head]]) {
                const cost = reached(queue[head]) + stretch.into
                if (blockOf[stretch.to] !== home || cost > budget) continue
                if (cost >= reached(stretch.to)) continue
                reach.set(stretch.to, cost)
                queue.push(stretch.to)
            }
        }
        const numbers = new Map<number, number>()
        for (const square of reach.keys()) {
            numbers.set(square, this.squares.length)
            this.squares.push(square)
            this.lanes.push([])
        }
        this.inside = this.squares.length
        for (let from = 0; from < this.inside; from++) {
            const square = this.squares[from]
            for (const stretch of net.stretches[square]) {
                const affordable = reached(square) + stretch.into <= budget
                const to = numbers.get(stretch.to)
                if (blockOf[stretch.to] === home) {
                    const affordableBack = reached(stretch.to) + stretch.back <= budget
                    if (to !== undefined && (affordable || affordableBack)) {
                        this.lanes[from].push({ ...stretch, to })
                    }
                } else if (stretch.to !== via && affordable) {
                    this.lanes[from].push({ ...stretch, to: this.squares.length })
                    this.squares.push(stretch.to)
                    this.lanes.push([
                        { to: from, into: stretch.back, back: stretch.into, border: stretch.border }
                    ])
                }
            }
        }
        this.tolls = this.squares.map((square) => net.tolls[square])
        this.passes = this.squares.map((square, at) => (at < this.inside ? net.passes[square] : 0))
        this.startCosts = this.squares.map((square, at) =>
            at < this.inside ? starts.get(square) : undefined
        )
        this.startsLeft = starts.size

        // The drafts grow with the squares open at once. Of two orders that each add the square
        // leaving the fewest open, one from the squares farthest from a start and one from the
        // nearest, the search takes the one that keeps fewer open.
        const far = (square: number) => Math.min(reached(this.squares[square]), budget + 1)
        const inward = this.planned((square) => -far(square))
        const outward = this.planned(far)
        this.plan = inward.load < outward.load ? inward : outward

        this.apart = this.squares.map((_, from) => this.apartFrom(from))
        this.fromStart = this.squares.map((_, square) =>
            Math.min(
                ...this.startCosts.map((cost, start) =>
                    cost === undefined
                        ? Number.POSITIVE_INFINITY
                        : cost - this.tolls[start] + this.apart[start][square]
                )
            )
        )
        this.bars = budget + 2
        const slots = Array.from({ length: this.plan.width }, (_, slot) => slot)
        this.slotOf = this.squares.map(() => NOWHERE)
        this.squareAt = slots.map(() => NOWHERE)
        this.idle = slots.map(() => 0)
        this.freeSlots = slots.reverse()
    }

    drives(): Drives {
        this.keep({
            slots: this.squareAt.map(() => UNTOUCHED),
            started: false,
            ended: false,
            least: 0,
            most: this.budget,
            crossed: 0,
            passed: 0,
            length: 0,
            key: ''
        })
        this.plan.order.forEach((square, place) => {
            const slot = this.freeSlots.pop()
            assertExists(slot, 'The plan counted the squares open at once')
            this.slotOf[square] = slot
            this.squareAt[slot] = square
            this.idle[slot] = 0
            for (const lane of this.lanes[square]) {
                if (this.plan.placeOf[lane.to] < place) this.decide(square, lane)
            }
            for (const gone of this.plan.leaving[place]) this.close(gone)
            this.prune()
        })
        return this.found
    }

    private planned(rank: (square: number) => number): Plan {
        const placed = this.squares.map(() => false)
        const undecided = this.lanes.map((lanes) => lanes.length)
        const order: number[] = []
        const score = (square: number): number[] => {
            const before = this.lanes[square].filter((lane) => placed[lane.to])
            const closes = before.filter((lane) => undecided[lane.to] === 1).length
            const staysOpen = before.length < this.lanes[square].length ? 1 : 0
            return [staysOpen - closes, -before.length, rank(square)]
        }
        const lower = (a: number[], b: number[]) => {
            const differing = a.findIndex((value, at) => value !== b[at])
            return differing >= 0 && a[differing] < b[differing]
        }
        while (order.length < this.squares.length) {
            let next = NOWHERE
            let lowest: number[] = []
            placed.forEach((isPlaced, square) => {
                if (isPlaced) return
                const scored = score(square)
                if (next !== NOWHERE && !lower(scored, lowest)) return
                next = square
                lowest = scored
            })
            placed[next] = true
            order.push(next)
            for (const lane of this.lanes[next]) undecided[lane.to]--
        }
        const placeOf = this.squares.map(() => 0)
        order.forEach((square, place) => (placeOf[square] = place))
        const leaving: number[][] = order.map(() => [])
        this.lanes.forEach((lanes, square) => {
            leaving[Math.max(placeOf[square], ...lanes.map((lane) => placeOf[lane.to]))].push(
                square
            )
        })
        let open = 0
        let width = 0
        let load = 0
        for (const gone of leaving) {
            open++
            width = Math.max(width, open)
            load += 2 ** open
            open -= gone.length
        }
        return { order, placeOf, leaving, width, load }
    }

    // The fewest borders between a square and each other one, tolls left out.
    private apartFrom(from: number): number[] {
        const apart = this.squares.map(() => Number.POSITIVE_INFINITY)
        apart[from] = 0
        const queue = [from]
        for (let head = 0; head < queue.length; head++) {
            for (const lane of this.lanes[queue[head]]) {
                const borders = apart[queue[head]] + lane.border
                if (borders >= apart[lane.to]) continue
                apart[lane.to] = borders
                queue.push(lane.to)
            }
        }
        return apart
    }

    private groupOf(value: number): number {
        return Math.floor(value / (2 * this.bars))
    }

    private leastAt(value: number): number {
        return (value >> 1) % this.bars
    }

    private odd(value: number): boolean {
        return value !== UNTOUCHED && (value & 1) === 1
    }

    private keyOf(draft: Draft): string {
        return String.fromCharCode(
            (draft.started ? 1 : 0) + (draft.ended ? 2 : 0),
            draft.least,
            draft.most,
            draft.crossed,
            draft.passed & 0x7fff,
            draft.passed >>> 15,
            ...draft.slots.map((value) => value + 1)
        )
    }

    private keep(draft: Draft) {
        draft.key = this.keyOf(draft)
        const known = this.drafts.get(draft.key)
        if (!known || draft.length < known.length) this.drafts.set(draft.key, draft)
    }

    private forget(draft: Draft) {
        if (this.drafts.get(draft.key) === draft) this.drafts.delete(draft.key)
    }

    // Names the groups in the order of their first slots, so that equal drafts have equal keys.
    private renamed(slots: number[]): number[] {
        const names: number[] = []
        return slots.map((value) => {
            if (value === UNTOUCHED) return value
            const group = this.groupOf(value)
            const name = names.indexOf(group)
            if (name < 0) names.push(group)
            return value + ((name < 0 ? names.length - 1 : name) - group) * 2 * this.bars
        })
    }

    private decide(square: number, lane: Stretch) {
        const mine = this.slotOf[square]
        const theirs = this.slotOf[lane.to]
        // A route that ends on a square without driving a stretch from it has spent its range.
        const leastMine = this.budget + 1 - lane.into
        const leastTheirs = this.budget + 1 - lane.back
        const step = { from: square, to: lane.to }
        for (const draft of [...this.drafts.values()]) {
            this.take(draft, square, lane, step)
            const here = draft.slots[mine]
            const there = draft.slots[theirs]
            const raiseHere = here !== UNTOUCHED && this.leastAt(here) < leastMine
            const raiseThere = there !== UNTOUCHED && this.leastAt(there) < leastTheirs
            if (!raiseHere && !raiseThere) continue
            this.forget(draft)
            const slots = draft.slots.slice()
            if (raiseHere) slots[mine] += 2 * (leastMine - this.leastAt(here))
            if (raiseThere) slots[theirs] += 2 * (leastTheirs - this.leastAt(there))
            this.keep({ ...draft, slots })
        }
        this.idle[mine] = Math.max(this.idle[mine], leastMine)
        this.idle[theirs] = Math.max(this.idle[theirs], leastTheirs)
    }

    private take(draft: Draft, square: number, lane: Stretch, step: Step) {
        const mine = this.slotOf[square]
        const theirs = this.slotOf[lane.to]
        const here = draft.slots[mine]
        const there = draft.slots[theirs]
        // A square is arrived on once for every two stretches driven at it, rounded up.
        const crossed =
            draft.crossed +
            lane.border +
            (this.odd(here) ? 0 : this.tolls[square]) +
            (this.odd(there) ? 0 : this.tolls[lane.to])
        if (crossed > draft.most) return
        const slots = draft.slots.slice()
        let passed = draft.passed
        if (here === UNTOUCHED) {
            slots[mine] = (this.plan.width * this.bars + this.idle[mine]) * 2
            passed |= this.passes[square]
        }
        if (there === UNTOUCHED) {
            slots[theirs] = ((this.plan.width + 1) * this.bars + this.idle[theirs]) * 2
            passed |= this.passes[lane.to]
        }
        const from = this.groupOf(slots[mine])
        const to = this.groupOf(slots[theirs])
        if (from !== to) {
            slots.forEach((value, slot) => {
                if (value !== UNTOUCHED && this.groupOf(value) === from) {
                    slots[slot] = value + (to - from) * 2 * this.bars
                }
            })
        }
        slots[mine] ^= 1
        slots[theirs] ^= 1
        this.keep({
            slots: this.renamed(slots),
            started: draft.started,
            ended: draft.ended,
            least: draft.least,
            most: draft.most,
            crossed,
            passed,
            length: draft.length + 1,
            before: draft,
            step,
            beyond: draft.beyond,
            key: ''
        })
    }

    // Every stretch at the square is decided. Left with an odd number of them it is an end of
    // the route: where it starts or where it stops. With an even number it is neither, or both.
    private close(gone: number) {
        const slot = this.slotOf[gone]
        const startCost = this.startCosts[gone]
        for (const draft of [...this.drafts.values()]) {
            const value = draft.slots[slot]
            const least = value === UNTOUCHED ? this.idle[slot] : this.leastAt(value)
            const mayStart = startCost !== undefined && !draft.started
            const mayEnd = !draft.ended && least <= this.budget
            if (value !== UNTOUCHED) this.forget(draft)
            if (this.odd(value)) {
                if (mayStart) {
                    const crossed = draft.crossed + startCost - this.tolls[gone]
                    const step = { start: gone }
                    this.leave({ ...draft, started: true, crossed, before: draft, step }, slot)
                }
                if (mayEnd) this.endAt(draft, gone, least)
                continue
            }
            if (value !== UNTOUCHED) this.leave(draft, slot)
            if (!mayStart || !mayEnd) continue
            const crossed = draft.crossed + startCost
            const passed = draft.passed | this.passes[gone]
            const step = { start: gone }
            const round = {
                started: true,
                ended: true,
                least,
                crossed,
                passed,
                before: draft,
                step
            }
            this.leave({ ...draft, ...round }, slot)
        }
        this.slotOf[gone] = NOWHERE
        this.freeSlots.push(slot)
        if (startCost === undefined || --this.startsLeft > 0) return
        for (const draft of [...this.drafts.values()]) if (!draft.started) this.forget(draft)
    }

    // Over a bridge the route goes on as far as the borders left allow. A draft is told apart
    // by the collections that makes, each good for the final costs that leave it to be made.
    private endAt(draft: Draft, gone: number, least: number) {
        const slot = this.slotOf[gone]
        if (gone < this.inside) {
            this.leave({ ...draft, ended: true, least }, slot)
            return
        }
        let span: { least: number; most: number; collections: number[] } | undefined
        const spans: { least: number; most: number; collections: number[] }[] = []
        for (let final = draft.crossed; final <= draft.most; final++) {
            const collections = [...this.over(gone, this.budget - final).keys()].sort(
                (a, b) => a - b
            )
            if (span && span.collections.join() === collections.join()) span.most = final
            else spans.push((span = { least: final, most: final, collections }))
        }
        for (const { least: atLeast, most, collections } of spans) {
            for (const passed of collections) {
                const beyond = { bridgehead: gone, passed }
                const ended = { ended: true, least: atLeast, most, passed: draft.passed | passed }
                this.leave({ ...draft, ...ended, beyond }, slot)
            }
        }
    }

    private over(bridgehead: number, left: number): Drives {
        const [bridge] = this.lanes[bridgehead]
        return this.onward(this.squares[bridgehead], this.squares[bridge.to], left)
    }

    private leave(draft: Draft, slot: number) {
        if (draft.crossed > draft.most) return
        const value = draft.slots[slot]
        const slots = draft.slots.slice()
        slots[slot] = UNTOUCHED
        const touched = slots.filter((other) => other !== UNTOUCHED)
        const group = value === UNTOUCHED ? NOWHERE : this.groupOf(value)
        if (!touched.some((other) => this.groupOf(other) === group)) {
            if (touched.length === 0) this.finish(draft)
            return
        }
        const least = draft.ended && draft.least <= draft.crossed ? 0 : draft.least
        this.keep({ ...draft, slots: this.renamed(slots), least })
    }

    private finish(draft: Draft) {
        if (!draft.started || !draft.ended || draft.crossed < draft.least) return
        const inBlock = () => this.trail(draft)
        if (!draft.beyond) {
            keepShorter(this.found, draft.passed, draft.length + 1, inBlock)
            return
        }
        const rest = this.over(draft.beyond.bridgehead, this.budget - draft.crossed).get(
            draft.beyond.passed
        )
        assertExists(rest, 'The collection beyond the bridge holds for every cost of its span')
        keepShorter(this.found, draft.passed, draft.length + rest.length, () => [
            ...inBlock().slice(0, -1),
            ...rest.squares()
        ])
    }

    private trail(draft: Draft): number[] {
        const chosen: [number, number][] = []
        let start = NOWHERE
        for (let at: Draft | undefined = draft; at?.step; at = at.before) {
            if ('start' in at.step) start = at.step.start
            else chosen.push([at.step.from, at.step.to])
        }
        return this.through(start, chosen).map((square) => this.squares[square])
    }

    // Drives every chosen stretch once (Hierholzer): on until stuck, then back up to the last
    // square with a stretch left and round from there.
    private through(start: number, chosen: [number, number][]): number[] {
        const left: { stretch: number; to: number }[][] = this.squares.map(() => [])
        chosen.forEach(([from, to], stretch) => {
            left[from].push({ stretch, to })
            left[to].push({ stretch, to: from })
        })
        const driven = chosen.map(() => false)
        const ahead = [start]
        const trail: number[] = []
        while (ahead.length > 0) {
            const square = ahead[ahead.length - 1]
            const next = left[square].pop()
            if (!next) trail.push(ahead.pop() ?? square)
            else if (!driven[next.stretch]) {
                driven[next.stretch] = true
                ahead.push(next.to)
            }
        }
        return trail.reverse()
    }

    private prune() {
        if (this.drafts.size <= this.sizeAfterPrune) return
        for (const draft of [...this.drafts.values()]) if (this.hopeless(draft)) this.forget(draft)
        this.dropNeedless()
        this.sizeAfterPrune = this.drafts.size
    }

    private groups(draft: Draft): number[][] {
        const groups: number[][] = []
        draft.slots.forEach((value, slot) => {
            if (value === UNTOUCHED) return
            const group = this.groupOf(value)
            while (groups.length <= group) groups.push([])
            groups[group].push(this.squareAt[slot])
        })
        return groups
    }

    // The route still has to drive from one group of chosen stretches to the next, and to the
    // first of them from a start: when the borders between them are more than it has left, no
    // stretches can complete the draft.
    private hopeless(draft: Draft): boolean {
        const groups = this.groups(draft)
        if (groups.length === 0) return false
        const gaps = groups.map((group, at) => {
            let gap = groups.length > 1 ? Number.POSITIVE_INFINITY : 0
            groups.forEach((other, otherAt) => {
                if (otherAt === at) return
                for (const a of group) for (const b of other) gap = Math.min(gap, this.apart[a][b])
            })
            return gap
        })
        const between = gaps.reduce((sum, gap) => sum + gap, 0)
        if (draft.started) return draft.crossed + between - Math.max(...gaps) > draft.most
        const fromStart = groups.map((group, at) => {
            const nearest = Math.min(...group.map((square) => this.fromStart[square]))
            return nearest + between - gaps[at]
        })
        return draft.crossed + Math.min(...fromStart) > draft.most
    }

    // Among drafts alike in what odd and even squares, start, end and collection they have,
    // one that joins its squares at least as well and asks no more of the route's end and
    // cost is completed by everything that completes the other, into the same collection.
    private dropNeedless() {
        const alike = new Map<string, Draft[]>()
        for (const draft of this.drafts.values()) {
            const parities = draft.slots.map((value) => (this.odd(value) ? 1 : 0)).join('')
            const key = `${draft.started}/${draft.ended}/${draft.passed}/${parities}`
            const others = alike.get(key)
            if (others) others.push(draft)
            else alike.set(key, [draft])
        }
        for (const drafts of alike.values()) {
            const dropped = drafts.map(() => false)
            drafts.forEach((draft, at) => {
                dropped[at] = drafts.some(
                    (other, otherAt) =>
                        otherAt !== at &&
                        !dropped[otherAt] &&
                        this.serves(other, draft) &&
                        !(otherAt > at && this.serves(draft, other))
                )
                if (dropped[at]) this.forget(draft)
            })
        }
    }

    private serves(draft: Draft, other: Draft): boolean {
        if (!draft.ended && draft.crossed !== other.crossed) return false
        const short = Math.max(0, draft.least - draft.crossed)
        if (short > Math.max(0, other.least - other.crossed)) return false
        if (draft.most - draft.crossed < other.most - other.crossed) return false
        const joinedTo = new Map<number, number>()
        const covered = new Set<number>()
        for (let slot = 0; slot < draft.slots.length; slot++) {
            const theirs = other.slots[slot]
            if (theirs === UNTOUCHED) continue
            const mine = draft.slots[slot]
            if (mine === UNTOUCHED || this.leastAt(mine) > this.leastAt(theirs)) return false
            const known = joinedTo.get(this.groupOf(theirs))
            if (known !== undefined && known !== this.groupOf(mine)) return false
            joinedTo.set(this.groupOf(theirs), this.groupOf(mine))
            covered.add(this.groupOf(mine))
        }
        return draft.slots.every((mine) => mine === UNTOUCHED || covered.has(this.groupOf(mine)))
    }
}

// The roads within range fall into blocks that no single stretch parts. A route that leaves a
// block over such a bridge cannot come back, so what it collects beyond depends only on the
// square it arrives on and the borders it has left.
class RoadRoutes {
    private readonly blockOf: number[]
    private readonly sizes: number[] = []
    private readonly known = new Map<string, Drives>()

    constructor(
        private readonly net: RoadNet,
        private readonly range: number
    ) {
        this.blockOf = net.squares.map(() => NOWHERE)
        const entered = net.squares.map(() => NOWHERE)
        net.squares.forEach((_, square) => {
            if (entered[square] === NOWHERE) this.visit(square, NOWHERE, entered, [])
        })
    }

    drives(): Drives {
        const startsIn = new Map<number, Map<number, number>>()
        for (const [square, start] of this.net.starts) {
            const starts = startsIn.get(this.blockOf[square]) ?? new Map<number, number>()
            startsIn.set(this.blockOf[square], starts.set(square, start.cost))
        }
        const all: Drives = new Map()
        for (const [block, starts] of startsIn) {
            const found =
                this.sizes[block] > 1
                    ? [this.inBlock(starts, NOWHERE, this.range)]
                    : [...starts].map(([square, cost]) =>
                          this.onward(square, NOWHERE, this.range - cost)
                      )
            for (const drives of found) {
                for (const [passed, drive] of drives)
                    keepShorter(all, passed, drive.length, drive.squares)
            }
        }
        return all
    }

    // Numbers the blocks (Tarjan): a square that reaches no square entered before it but through
    // the stretch it was entered by closes a block with the squares entered since.
    private visit(square: number, from: number, entered: number[], open: number[]): number {
        let lowest = (entered[square] = entered.filter((at) => at !== NOWHERE).length)
        open.push(square)
        for (const { to } of this.net.stretches[square]) {
            if (to === from) continue
            const reaches =
                entered[to] === NOWHERE ? this.visit(to, square, entered, open) : entered[to]
            lowest = Math.min(lowest, reaches)
        }
        if (lowest < entered[square]) return lowest
        const members = open.splice(open.indexOf(square))
        for (const member of members) this.blockOf[member] = this.sizes.length
        this.sizes.push(members.length)
        return lowest
    }

    private inBlock(starts: Map<number, number>, via: number, budget: number): Drives {
        return new BlockSearch(this.net, this.blockOf, starts, via, budget, this.onward).drives()
    }

    // Every collection still to be made from a square the buyer has just arrived on over the
    // bridge from `via`, with `left` borders to go.
    private readonly onward: Onward = (square, via, left) => {
        const key = `${square}/${via}/${left}`
        const known = this.known.get(key)
        if (known) return known
        const drives =
            this.sizes[this.blockOf[square]] > 1
                ? this.inBlock(
                      new Map([[square, this.net.tolls[square]]]),
                      via,
                      left + this.net.tolls[square]
                  )
                : this.alongRoad(square, via, left)
        this.known.set(key, drives)
        return drives
    }

    private alongRoad(square: number, via: number, left: number): Drives {
        const passes = this.net.passes[square]
        const drives: Drives = new Map()
        for (const stretch of this.net.stretches[square]) {
            if (stretch.to === via || stretch.into > left) continue
            for (const [passed, rest] of this.onward(stretch.to, square, left - stretch.into)) {
                keepShorter(drives, passed | passes, rest.length + 1, () => [
                    square,
                    ...rest.squares()
                ])
            }
        }
        if (drives.size === 0) drives.set(passes, { length: 1, squares: () => [square] })
        return drives
    }
}

// Leaves out of a route the loops that cross no border, miss its last square and pass no source
// the rest of it misses: what is left is as much a route and collects the same.
function withoutIdleLoops(net: RoadNet, route: number[]): number[] {
    const last = route[route.length - 1]
    const crossed = [0]
    const passedBefore = [net.passes[route[0]]]
    for (let at = 1; at < route.length; at++) {
        const driven = net.stretches[route[at - 1]].find((stretch) => stretch.to === route[at])
        assertExists(driven, 'A route goes from one road square to the next')
        crossed.push(crossed[at - 1] + driven.into)
        passedBefore.push(passedBefore[at - 1] | net.passes[route[at]])
    }
    const passedAfter = route.map(() => 0)
    for (let at = route.length - 2; at >= 0; at--) {
        passedAfter[at] = passedAfter[at + 1] | net.passes[route[at + 1]]
    }
    const seenAt = new Map<number, number[]>()
    for (let to = 0; to < route.length; to++) {
        const earlier = seenAt.get(route[to]) ?? []
        seenAt.set(route[to], [...earlier, to])
        if (route[to] === last) continue
        const from = earlier.find(
            (at) =>
                crossed[at] === crossed[to] &&
                (passedBefore[at] | passedAfter[to]) === passedBefore[route.length - 1] &&
                !route.slice(at, to).includes(last)
        )
        if (from === undefined) continue
        return withoutIdleLoops(net, [...route.slice(0, from + 1), ...route.slice(to + 1)])
    }
    return route
}

// One route for every collection of sources a route within range can make.
export function roadRouteOptions(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number
): RouteOption[] {
    const net = roadNet(state, board, playerId, range)
    const options: RouteOption[] = []
    for (const [passed, drive] of new RoadRoutes(net, range).drives()) {
        if (passed === 0) continue
        const squares = withoutIdleLoops(net, drive.squares())
        const start = net.starts.get(squares[0])
        assertExists(start, 'A route starts beside an entrance')
        const route = squares.map((square) => net.squares[square])
        options.push({ from: start.from, route, sources: sourcesAlong(board, route) })
    }
    return options
}
