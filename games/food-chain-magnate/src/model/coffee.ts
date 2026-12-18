import { assert, assertExists, type Point } from '@tabletop/common'
import { Good } from '../components/goods.js'
import { cellKey, type CellKey } from '../components/map.js'
import { restaurantCells, type Board, type Drive } from './board.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import { hasDriveIn } from './reach.js'

// Somewhere a house on its way to dinner can stop for a coffee: an open restaurant or a coffee
// shop.
export type CoffeePlace = {
    id: string
    playerId: string
    cells: Point[]
    // The squares a car can pull up beside.
    doors: Point[]
    restaurant: boolean
}

export function coffeePlaces(state: HydratedFoodChainGameState, board: Board): CoffeePlace[] {
    return [
        ...state.restaurants
            .filter((restaurant) => restaurant.open)
            .map((restaurant) => ({
                id: restaurant.id,
                playerId: restaurant.playerId,
                cells: restaurantCells(restaurant.cell),
                doors: board.entrances(restaurant, hasDriveIn(state, restaurant.playerId)),
                restaurant: true
            })),
        ...state.coffeeShops.map((shop) => ({
            id: shop.id,
            playerId: shop.playerId,
            cells: [shop.cell],
            doors: [shop.cell],
            restaurant: false
        }))
    ]
}

// More ways to stop than any map of this game allows; a search that runs past it has gone wrong.
const MOST_ROUTES = 100_000

// A car on a road square, and the square it came from: it never turns round on the spot.
type Heading = {
    key: string
    from: Point
    at: Point
    // Tile borders crossed driving onto the square.
    cost: number
    next: Heading[]
    before: Heading[]
    driven: number
    left: number
    // Tile borders to the restaurant's door from here, where the square lies beside one, and
    // that door.
    arrival?: number
    door?: Point
    stretch?: Stretch
    index?: number
    low?: number
    stacked?: boolean
}

// Headings a car can drive between in both directions without crossing a tile border: a loop of
// road, round which it passes every place it likes.
type Stretch = { stops: Stops; arrives: boolean; next: Set<Stretch>; routes?: Set<Stops> }

// Which of the places selling coffee a drive passes: a letter for each, '1' where it does.
type Stops = string

function both(a: Stops, b: Stops): Stops {
    return [...a].map((passed, index) => (passed === '1' || b[index] === '1' ? '1' : '0')).join('')
}

function common(a: Stops, b: Stops): Stops {
    return [...a].map((passed, index) => (passed === '1' && b[index] === '1' ? '1' : '0')).join('')
}

const UNREACHED = Number.POSITIVE_INFINITY

function nearest(
    headings: readonly Heading[],
    start: (heading: Heading) => number,
    neighbors: (heading: Heading) => [Heading, number][],
    record: (heading: Heading, distance: number) => boolean
) {
    const queue: [Heading, number][] = []
    for (const heading of headings) {
        const distance = start(heading)
        if (distance !== UNREACHED && record(heading, distance)) queue.push([heading, distance])
    }
    while (queue.length > 0) {
        queue.sort((a, b) => a[1] - b[1])
        const [[heading, distance]] = queue.splice(0, 1)
        for (const [other, cost] of neighbors(heading)) {
            if (record(other, distance + cost)) queue.push([other, distance + cost])
        }
    }
}

// The drives from the house to the restaurant over the given number of tile borders: where
// they set out, how they go on from a heading and where they pull up. Loops are allowed,
// turning round is not (the designer on the forum, 2020).
type ShortestWays = {
    starts: Heading[]
    onward: (heading: Heading) => Heading[]
    arrives: (heading: Heading) => boolean
}

function shortestWays(
    board: Board,
    lot: readonly Point[],
    destination: CoffeePlace,
    distance: number
): ShortestWays {
    const headings = new Map<string, Heading>()
    const arrivalAt = new Map<CellKey, { cost: number; door: Point }>()
    for (const door of destination.doors) {
        for (const road of board.roadsBeside(door)) {
            const cost = board.crossing(road, door)
            const known = arrivalAt.get(cellKey(road))
            if (!known || cost < known.cost) arrivalAt.set(cellKey(road), { cost, door })
        }
    }
    const heading = (from: Point, at: Point): { found: Heading; fresh: boolean } => {
        const key = `${cellKey(from)}>${cellKey(at)}`
        const known = headings.get(key)
        if (known) return { found: known, fresh: false }
        const arrival = arrivalAt.get(cellKey(at))
        const found: Heading = {
            key,
            from,
            at,
            cost: board.crossing(from, at),
            next: [],
            before: [],
            driven: UNREACHED,
            left: UNREACHED,
            ...(arrival === undefined ? {} : { arrival: arrival.cost, door: arrival.door })
        }
        headings.set(key, found)
        return { found, fresh: true }
    }
    const starts: Heading[] = []
    const open: Heading[] = []
    for (const cell of lot) {
        for (const road of board.roadsBeside(cell)) {
            const { found, fresh } = heading(cell, road)
            if (!fresh) continue
            starts.push(found)
            open.push(found)
        }
    }
    while (open.length > 0) {
        const current = open.pop()
        if (!current) break
        for (const road of board.roadLinks(current.at)) {
            if (cellKey(road) === cellKey(current.from)) continue
            const { found, fresh } = heading(current.at, road)
            current.next.push(found)
            found.before.push(current)
            if (fresh) open.push(found)
        }
    }
    const all = [...headings.values()]
    nearest(
        starts,
        (start) => start.cost,
        (current) => current.next.map((next) => [next, next.cost]),
        (current, driven) => {
            if (driven >= current.driven) return false
            current.driven = driven
            return true
        }
    )
    nearest(
        all,
        (current) => current.arrival ?? UNREACHED,
        (current) => current.before.map((before) => [before, current.cost]),
        (current, left) => {
            if (left >= current.left) return false
            current.left = left
            return true
        }
    )
    return {
        starts: starts.filter((start) => start.driven + start.left === distance),
        onward: (current) =>
            current.next.filter((next) => current.driven + next.cost + next.left === distance),
        arrives: (current) =>
            current.arrival !== undefined && current.driven + current.arrival === distance
    }
}

// Every set of places a car can pass on one of those drives.
function waysToStop(
    { starts, onward, arrives }: ShortestWays,
    nowhere: Stops,
    stopsBeside: ReadonlyMap<CellKey, Stops>
): Set<Stops> {
    // Tarjan's strongly connected components, which come out with the end of the drive first.
    const stretches: Stretch[] = []
    const stack: Heading[] = []
    let counter = 0
    const visit = (current: Heading) => {
        current.index = current.low = counter++
        stack.push(current)
        current.stacked = true
        for (const next of onward(current)) {
            if (next.index === undefined) {
                visit(next)
                current.low = Math.min(current.low ?? 0, next.low ?? 0)
            } else if (next.stacked) {
                current.low = Math.min(current.low ?? 0, next.index)
            }
        }
        if (current.low !== current.index) return
        const stretch: Stretch = { stops: nowhere, arrives: false, next: new Set() }
        const members: Heading[] = []
        for (;;) {
            const member = stack.pop()
            assertExists(member, 'A heading on the stack closes the loop')
            member.stacked = false
            member.stretch = stretch
            members.push(member)
            if (member === current) break
        }
        for (const member of members) {
            stretch.stops = both(stretch.stops, stopsBeside.get(cellKey(member.at)) ?? nowhere)
            if (arrives(member)) stretch.arrives = true
            for (const next of onward(member)) {
                if (next.stretch && next.stretch !== stretch) stretch.next.add(next.stretch)
            }
        }
        stretches.push(stretch)
    }
    for (const start of starts) {
        if (start.index === undefined) visit(start)
    }

    let counted = 0
    for (const stretch of stretches) {
        const routes = new Set<Stops>()
        if (stretch.arrives) routes.add(stretch.stops)
        for (const next of stretch.next) {
            for (const later of next.routes ?? []) routes.add(both(stretch.stops, later))
        }
        counted += routes.size
        assert(counted < MOST_ROUTES, 'Too many routes to dinner')
        stretch.routes = routes
    }
    const ways = new Set<Stops>()
    for (const start of starts) {
        for (const route of start.stretch?.routes ?? []) ways.add(route)
    }
    return ways
}

// The way from the restaurant to the house, as a delivery's route is written.
export type CoffeeDrive = Pick<Drive, 'from' | 'road' | 'to'>

// Of those drives the one over the fewest squares that passes every place asked for, searched
// breadth first over where the car is and which of the places it has passed.
function driveStopping(
    { starts, onward, arrives }: ShortestWays,
    asked: Stops,
    stopsBeside: ReadonlyMap<CellKey, Stops>
): CoffeeDrive | undefined {
    type Leg = { heading: Heading; passed: Stops; before?: Leg }
    const passing = (heading: Heading, passed: Stops): Stops =>
        both(passed, common(stopsBeside.get(cellKey(heading.at)) ?? passed, asked))
    const nowhere: Stops = '0'.repeat(asked.length)
    const seen = new Set<string>()
    let legs: Leg[] = starts.map((heading) => ({ heading, passed: passing(heading, nowhere) }))
    while (legs.length > 0) {
        const further: Leg[] = []
        for (const leg of legs) {
            const key = `${leg.heading.key}|${leg.passed}`
            if (seen.has(key)) continue
            seen.add(key)
            const { door } = leg.heading
            if (door && leg.passed === asked && arrives(leg.heading)) {
                const road: Point[] = []
                let first = leg
                for (let back: Leg | undefined = leg; back; back = back.before) {
                    road.push(back.heading.at)
                    first = back
                }
                return { from: door, road, to: first.heading.from }
            }
            for (const next of onward(leg.heading)) {
                further.push({ heading: next, passed: passing(next, leg.passed), before: leg })
            }
        }
        legs = further
    }
    return undefined
}

export type CoffeeRun = {
    stops: CoffeePlace[]
    // The places only some of the ways as good as each other pass, where the house buys nothing.
    undecided: CoffeePlace[]
    // The drive past every stop, where the house made any.
    drive?: CoffeeDrive
}

// The places where a house stops for coffee on its way to dinner. It drives a shortest route,
// counted in tile borders, and of several the one with the most coffee to be had; where
// several are equal in that too, it stops only at the places all of them pass (rulebook, Coffee).
export function coffeeRun(
    state: HydratedFoodChainGameState,
    board: Board,
    places: readonly CoffeePlace[],
    lot: readonly Point[],
    sellerId: string,
    distance: number
): CoffeeRun {
    const stockOf = (playerId: string) => state.getPlayerState(playerId).goods[Good.Coffee]
    const selling = places.filter((place) => stockOf(place.playerId) > 0)
    if (selling.length === 0) return { stops: [], undecided: [] }
    const destinations = places.filter(
        (place) =>
            place.restaurant &&
            place.playerId === sellerId &&
            board.distanceTo([...lot], board.roadDistances(place.doors)) === distance
    )
    const nowhere: Stops = '0'.repeat(selling.length)
    const only = (place: CoffeePlace): Stops =>
        selling.map((other) => (other === place ? '1' : '0')).join('')

    const drives = destinations.map((destination) => {
        const stopsBeside = new Map<CellKey, Stops>()
        for (const place of selling) {
            // Nobody drinks coffee at the restaurant where they eat.
            if (place === destination) continue
            for (const door of place.doors) {
                for (const road of board.roadsBeside(door)) {
                    const key = cellKey(road)
                    stopsBeside.set(key, both(stopsBeside.get(key) ?? nowhere, only(place)))
                }
            }
        }
        return { ways: shortestWays(board, lot, destination, distance), stopsBeside }
    })
    const ways = new Set<Stops>()
    for (const drive of drives) {
        for (const way of waysToStop(drive.ways, nowhere, drive.stopsBeside)) ways.add(way)
    }

    const passes = (way: Stops, place: CoffeePlace) => way[selling.indexOf(place)] === '1'
    const cups = (way: Stops): number => {
        const stops = new Map<string, number>()
        for (const place of selling) {
            if (passes(way, place)) stops.set(place.playerId, (stops.get(place.playerId) ?? 0) + 1)
        }
        return [...stops].reduce(
            (total, [playerId, count]) => total + Math.min(count, stockOf(playerId)),
            0
        )
    }
    const routes = [...ways]
    const most = Math.max(0, ...routes.map(cups))
    const best = routes.filter((way) => cups(way) === most)
    const poured = new Map<string, number>()
    const stops = selling.filter((place) => {
        if (best.length === 0 || !best.every((way) => passes(way, place))) return false
        const served = poured.get(place.playerId) ?? 0
        if (served >= stockOf(place.playerId)) return false
        poured.set(place.playerId, served + 1)
        return true
    })
    const undecided = selling.filter(
        (place) =>
            best.some((way) => passes(way, place)) && !best.every((way) => passes(way, place))
    )
    if (stops.length === 0) return { stops, undecided }
    const asked = stops.map(only).reduce(both, nowhere)
    const [drive] = drives
        .flatMap(({ ways: shortest, stopsBeside }) => {
            const found = driveStopping(shortest, asked, stopsBeside)
            return found ? [found] : []
        })
        .sort((a, b) => a.road.length - b.road.length)
    assertExists(drive, 'A house that stops for coffee drives past every stop')
    return { stops, undecided, drive }
}
