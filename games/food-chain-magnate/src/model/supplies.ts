import { assertExists, type Point } from '@tabletop/common'
import { employeeDefinition, type Buying } from '../components/employees.js'
import { noGoods, type Goods } from '../components/goods.js'
import { ORTHOGONAL, TILE_SIZE, cellKey, sameCell } from '../components/map.js'
import { MilestoneId } from '../components/milestones.js'
import { DRINKS_FACTOR_WITH_MILESTONE } from '../components/setup.js'
import type { Board, DrinkSource } from './board.js'
import type { HydratedFoodChainGameState } from './gameState.js'
import type { HydratedFoodChainPlayerState } from './playerState.js'
import { entrancesOf } from './reach.js'

export type RouteBuyer = { perSource: number; range: number; byAir: boolean }

export function routeBuyer(buying: Buying | undefined): RouteBuyer | undefined {
    return buying && 'perSource' in buying ? buying : undefined
}

export function buyerRange(player: HydratedFoodChainPlayerState, buyer: RouteBuyer): number {
    return buyer.range + (player.has(MilestoneId.FirstCartOperator) ? 1 : 0)
}

export function drinksPerSource(player: HydratedFoodChainPlayerState, perSource: number): number {
    return perSource + (player.has(MilestoneId.FirstErrandBoy) ? 1 : 0)
}

// The buyers who drive or fly a route bring twice the drinks from every source for the chain of
// the first cart operator used (rulebook errata, 2nd edition).
export function routeDrinksPerSource(
    player: HydratedFoodChainPlayerState,
    perSource: number
): number {
    const doubled = player.has(MilestoneId.FirstCartOperatorUsed) ? DRINKS_FACTOR_WITH_MILESTONE : 1
    return drinksPerSource(player, perSource) * doubled
}

export function buyingOf(player: HydratedFoodChainPlayerState, employeeId: string): Buying {
    const buying = employeeDefinition(player.employee(employeeId).type).buys
    assertExists(buying, 'That employee buys no drinks')
    return buying
}

// Each source beside the route counts once.
export function sourcesAlong(board: Board, route: Point[]): DrinkSource[] {
    const beside = new Set(route.flatMap((cell) => board.neighbors(cell)).map(cellKey))
    return board.drinkSources.filter((source) => beside.has(cellKey(source.cell)))
}

export function sourcesUnder(board: Board, tiles: Point[]): DrinkSource[] {
    return board.drinkSources.filter((source) =>
        tiles.some((tile) => sameCell(tile, board.tileOf(source.cell)))
    )
}

export function drinksFrom(sources: DrinkSource[], each: number): Goods {
    const drinks = noGoods()
    for (const source of sources) drinks[source.good] += each
    return drinks
}

function stretch(from: Point, to: Point): string {
    return [cellKey(from), cellKey(to)].sort().join('>')
}

// A route never drives a stretch twice, so it may loop but not turn back, and it goes on until
// the road or the range ends.
export function roadRouteProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number,
    route: Point[]
): string | undefined {
    const [first] = route
    if (!first) return 'A route must have at least one road square'
    if (!route.every((cell) => board.isRoad(cell))) return 'A route must follow the roads'
    const starts = entrancesOf(state, board, playerId, true).filter((entrance) =>
        board.roadsBeside(entrance).some((road) => sameCell(road, first))
    )
    if (starts.length === 0) return 'A route must start at one of your restaurants'
    let crossed = Math.min(...starts.map((entrance) => board.crossing(entrance, first)))
    const driven = new Set<string>()
    for (let index = 1; index < route.length; index++) {
        const from = route[index - 1]
        const to = route[index]
        if (!board.roadLinks(from).some((next) => sameCell(next, to))) {
            return 'A route must go from one road square to the next'
        }
        if (driven.has(stretch(from, to)))
            return 'A route cannot drive the same stretch of road twice'
        driven.add(stretch(from, to))
        crossed += board.crossing(from, to)
    }
    if (crossed > range) return 'That route is longer than the buyer’s range'
    const last = route[route.length - 1]
    const goesOn = board
        .roadLinks(last)
        .some(
            (next) =>
                !driven.has(stretch(last, next)) && crossed + board.crossing(last, next) <= range
        )
    return goesOn ? 'A buyer must drive on until the road or the range ends' : undefined
}

function tilesBeside(board: Board, tile: Point): Point[] {
    return ORTHOGONAL.map((step) => ({ x: tile.x + step.x, y: tile.y + step.y })).filter((next) =>
        board.contains({ x: next.x * TILE_SIZE, y: next.y * TILE_SIZE })
    )
}

// A flight passes over no tile twice and always flies its full range: no map is too small for
// one, so a flight that boxes itself in short of the range is not allowed.
export function flightProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number,
    tiles: Point[]
): string | undefined {
    const [first] = tiles
    if (!first) return 'A flight must cover at least one tile'
    const homes = entrancesOf(state, board, playerId, true).map((entrance) =>
        board.tileOf(entrance)
    )
    if (!homes.some((home) => sameCell(home, first)))
        return 'A flight must start over one of your restaurants'
    if (new Set(tiles.map(cellKey)).size !== tiles.length)
        return 'A flight cannot cover the same tile twice'
    for (let index = 1; index < tiles.length; index++) {
        if (!tilesBeside(board, tiles[index - 1]).some((next) => sameCell(next, tiles[index]))) {
            return 'A flight must move between tiles that share a side'
        }
    }
    const flown = tiles.length - 1
    if (flown > range) return 'That flight is longer than the pilot’s range'
    return flown < range ? 'A pilot must fly the whole range' : undefined
}

function sourcesKey(sources: DrinkSource[]): string {
    return sources
        .map((source) => cellKey(source.cell))
        .sort()
        .join('|')
}

export type FlightOption = { tiles: Point[]; sources: DrinkSource[] }

export function flightOptions(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number
): FlightOption[] {
    const found = new Map<string, FlightOption>()
    const fly = (tiles: Point[]) => {
        if (tiles.length - 1 === range) {
            const sources = sourcesUnder(board, tiles)
            if (!found.has(sourcesKey(sources))) {
                found.set(sourcesKey(sources), { tiles: [...tiles], sources })
            }
            return
        }
        const last = tiles[tiles.length - 1]
        const onward = tilesBeside(board, last).filter(
            (next) => !tiles.some((tile) => sameCell(tile, next))
        )
        for (const next of onward) {
            tiles.push(next)
            fly(tiles)
            tiles.pop()
        }
    }
    const homes = new Map<string, Point>()
    for (const entrance of entrancesOf(state, board, playerId, true)) {
        const home = board.tileOf(entrance)
        homes.set(cellKey(home), home)
    }
    for (const home of homes.values()) fly([home])
    return [...found.values()].filter((option) => option.sources.length > 0)
}
