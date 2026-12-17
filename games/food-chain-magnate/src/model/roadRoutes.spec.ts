import { assertExists, type Point } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { EmployeeType } from '../components/employees.js'
import { ROAD_TILES } from '../components/lobbying.js'
import { ROTATIONS, cellKey, type CellKey } from '../components/map.js'
import { opening, restaurant, staff, town } from '../testing/position.js'
import { Board, roadCells, type DrinkSource } from './board.js'
import type { HydratedFoodChainGameState, LaidRoad } from './gameState.js'
import { entrancesOf } from './reach.js'
import { roadRouteOptions } from './roadRoutes.js'
import { roadRouteProblem, sourcesAlong } from './supplies.js'

const RANGE = 4
const RANGES = [1, 2, 3, 4]

function collection(sources: DrinkSource[]): string {
    return sources
        .map((source) => cellKey(source.cell))
        .sort()
        .join(' ')
}

// Every collection a buyer can make, found the plain way: each route is driven square by
// square along every stretch it has not driven yet, until none is left within range.
function collectionsByDriving(
    state: HydratedFoodChainGameState,
    board: Board,
    playerId: string,
    range: number
): string[] {
    const found = new Set<string>()
    const stretch = (from: Point, to: Point) => [cellKey(from), cellKey(to)].sort().join('>')
    const drive = (route: Point[], crossed: number, driven: Set<string>) => {
        const last = route[route.length - 1]
        const onward = board
            .roadLinks(last)
            .filter(
                (next) =>
                    !driven.has(stretch(last, next)) &&
                    crossed + board.crossing(last, next) <= range
            )
        for (const next of onward) {
            const longer = new Set(driven).add(stretch(last, next))
            drive([...route, next], crossed + board.crossing(last, next), longer)
        }
        if (onward.length === 0) found.add(collection(sourcesAlong(board, route)))
    }
    const starts = new Map<CellKey, { road: Point; crossed: number }>()
    for (const entrance of entrancesOf(state, board, playerId, true)) {
        for (const road of board.roadsBeside(entrance)) {
            const crossed = board.crossing(entrance, road)
            const known = starts.get(cellKey(road))
            if (!known || crossed < known.crossed) starts.set(cellKey(road), { road, crossed })
        }
    }
    for (const { road, crossed } of starts.values()) {
        if (crossed <= range) drive([road], crossed, new Set())
    }
    return [...found].filter((sources) => sources !== '').sort()
}

function loopsClosed(state: HydratedFoodChainGameState): number {
    const board = new Board(state)
    const roads = board.cells().filter((cell) => board.isRoad(cell))
    return roads.reduce((loops, road) => loops + board.roadLinks(road).length / 2 - 1, 0)
}

// Lays road tiles, the largest first, each joined to the roads where it closes the most loops.
function layRoads(state: HydratedFoodChainGameState, count: number) {
    const shapes = [...ROAD_TILES]
        .reverse()
        .flatMap((tile) => Array.from({ length: tile.copies }, () => tile.shape))
    for (const shape of shapes.slice(0, count)) {
        const board = new Board(state)
        let best: LaidRoad | undefined
        let most = Number.NEGATIVE_INFINITY
        for (const cell of board.cells()) {
            for (const rotation of ROTATIONS) {
                const road = { shape, cell, rotation, underConstruction: false }
                const squares = roadCells(road)
                if (!squares.every((square) => board.isFree(square))) continue
                if (!squares.some((square) => board.roadsBeside(square).length > 0)) continue
                state.roads.push(road)
                const loops = loopsClosed(state)
                state.roads.pop()
                if (loops <= most) continue
                most = loops
                best = road
            }
        }
        assertExists(best, 'The town has room for another road tile')
        state.roads.push(best)
    }
}

const TOWNS = [
    [[5, 3, 4]],
    [
        [5, 3, 4],
        [1, 2, 6]
    ],
    [
        [5, 3, 4],
        [1, 2, 6],
        [7, 8, 9]
    ]
]

function townWithRoads(rows: number[][], roadTiles: number) {
    const state = opening(2)
    const [buyer] = state.players.map((player) => player.playerId)
    town(state, rows)
    restaurant(state, buyer, { x: 8, y: 0 }, { x: 8, y: 1 })
    layRoads(state, roadTiles)
    return { state, buyer }
}

function expectLegalRoutes(
    state: HydratedFoodChainGameState,
    board: Board,
    buyer: string,
    range: number
): string[] {
    const options = roadRouteOptions(state, board, buyer, range)
    for (const option of options) {
        expect(roadRouteProblem(state, board, buyer, range, option.route)).toBeUndefined()
        expect(board.roadsBeside(option.from)).toContainEqual(option.route[0])
        expect(option.sources).toEqual(sourcesAlong(board, option.route))
    }
    return options.map((option) => collection(option.sources)).sort()
}

describe('the routes offered to a buyer on the road', () => {
    const expectSameAsDriving = (
        state: HydratedFoodChainGameState,
        board: Board,
        buyer: string
    ) => {
        for (const range of RANGES) {
            const offered = expectLegalRoutes(state, board, buyer, range)
            expect(offered).toEqual(collectionsByDriving(state, board, buyer, range))
        }
    }

    it.each(TOWNS.map((rows) => ({ rows })))(
        'make every collection of the printed roads $rows',
        ({ rows }) => {
            const { state, buyer } = townWithRoads(rows, 0)
            expectSameAsDriving(state, new Board(state), buyer)
            expect(roadRouteOptions(state, new Board(state), buyer, RANGE).length).toBeGreaterThan(
                0
            )
        }
    )

    it.each(TOWNS.map((rows) => ({ rows })))(
        'make every collection once a road tile closes loops $rows',
        ({ rows }) => {
            const { state, buyer } = townWithRoads(rows, 1)
            expectSameAsDriving(state, new Board(state), buyer)
        }
    )

    it.each(TOWNS.map((rows) => ({ rows })))(
        'make every collection once two road tiles close loops $rows',
        ({ rows }) => {
            const { state, buyer } = townWithRoads(rows, 2)
            expect(loopsClosed(state)).toBeGreaterThan(loopsClosed(townWithRoads(rows, 0).state))
            expectSameAsDriving(state, new Board(state), buyer)
        }
    )

    it('start from every side of a restaurant with a drive-in', () => {
        const { state, buyer } = townWithRoads(TOWNS[2], 2)
        staff(state, buyer, EmployeeType.LocalManager)
        expectSameAsDriving(state, new Board(state), buyer)
    })

    it('count the roadworks of a dinner board', () => {
        const { state, buyer } = townWithRoads(TOWNS[2], 2)
        const open = new Board(state)
        const roads = open.cells().filter((cell) => open.isRoad(cell))
        state.roadworks = roads.filter((_, at) => at % 3 === 0)
        const atDinner = new Board(state, true)
        expectSameAsDriving(state, atDinner, buyer)
        expect(collectionsByDriving(state, atDinner, buyer, RANGE)).not.toEqual(
            collectionsByDriving(state, open, buyer, RANGE)
        )
    })

    it.each(TOWNS.slice(1).map((rows) => ({ rows })))(
        'are found when every road tile closes loops $rows',
        ({ rows }) => {
            const { state, buyer } = townWithRoads(rows, 8)
            expect(state.roads).toHaveLength(8)
            const board = new Board(state)
            for (const range of [2, 3, 4]) {
                expect(expectLegalRoutes(state, board, buyer, range).length).toBeGreaterThan(0)
            }
        }
    )
})
