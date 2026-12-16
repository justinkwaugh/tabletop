import { describe, expect, it } from 'vitest'
import type { Point } from '@tabletop/common'
import { TILE_SIZE, cellKey } from '../components/map.js'
import { opening } from '../testing/position.js'
import { Board } from './board.js'
import { Axis } from './gameState.js'
import { playerRoads } from './reach.js'

const TABLES = [2, 3, 4, 5]
const MIDDLE = (TILE_SIZE - 1) / 2

function squares(board: Board): Point[] {
    const all: Point[] = []
    for (let y = 0; y < board.height; y++) {
        for (let x = 0; x < board.width; x++) all.push({ x, y })
    }
    return all
}

function roads(board: Board): Point[] {
    return squares(board).filter((cell) => board.isRoad(cell))
}

describe.each(TABLES)('the roads of a %i-player map', (count) => {
    const state = opening(count)
    const board = new Board(state)

    it('lead both ways', () => {
        for (const road of roads(board)) {
            for (const next of board.roadLinks(road)) {
                expect(board.roadLinks(next).map(cellKey), cellKey(road)).toContain(cellKey(road))
            }
        }
    })

    it('join the next tile only through the middle of the shared edge', () => {
        for (const road of roads(board)) {
            for (const next of board.roadLinks(road)) {
                if (board.crossing(road, next) === 0) continue
                const along = next.x !== road.x ? road.y : road.x
                expect(along % TILE_SIZE, `${cellKey(road)} to ${cellKey(next)}`).toBe(MIDDLE)
            }
        }
    })

    it('never turn from one road of an overpass onto the other', () => {
        for (const middle of roads(board)) {
            const over = board.overpass(middle)
            if (over === undefined) continue
            for (const next of board.roadLinks(middle)) {
                expect(over === Axis.Row ? next.y : next.x).toBe(
                    over === Axis.Row ? middle.y : middle.x
                )
            }
            const before =
                over === Axis.Row
                    ? { x: middle.x, y: middle.y - 1 }
                    : { x: middle.x - 1, y: middle.y }
            const beyond =
                over === Axis.Row
                    ? { x: middle.x, y: middle.y + 1 }
                    : { x: middle.x + 1, y: middle.y }
            const under = board.roadLinks(before).map(cellKey)
            expect(under).toContain(cellKey(beyond))
            expect(under).not.toContain(cellKey(middle))
        }
    })

    it('are counted from a restaurant in tile borders crossed', () => {
        for (const playerId of state.turnManager.turnOrder) {
            const [restaurant] = state.restaurantsOf(playerId)
            const reached = playerRoads(state, board, playerId, true)
            expect(reached.size).toBeGreaterThan(0)
            const home = board.tileOf(restaurant.entrance)
            for (const road of roads(board)) {
                const distance = reached.get(cellKey(road))
                if (distance === undefined) continue
                const tile = board.tileOf(road)
                const apart = Math.abs(tile.x - home.x) + Math.abs(tile.y - home.y)
                expect(distance, cellKey(road)).toBeGreaterThanOrEqual(apart)
                if (apart === 0) expect(distance % 2).toBe(0)
            }
        }
    })

    it('reach more with a drive-in than with one door', () => {
        const [playerId] = state.turnManager.turnOrder
        const [restaurant] = state.restaurantsOf(playerId)
        const door = board.roadDistances(board.entrances(restaurant, false))
        const driveIn = board.roadDistances(board.entrances(restaurant, true))
        expect(board.entrances(restaurant, false)).toEqual([restaurant.entrance])
        expect(board.entrances(restaurant, true)).toHaveLength(4)
        for (const [road, distance] of door) {
            expect(driveIn.get(road), road).toBeLessThanOrEqual(distance)
        }
    })
})

describe('the maps', () => {
    it('have an overpass among them', () => {
        const found = TABLES.some((count) => {
            const board = new Board(opening(count))
            return roads(board).some((road) => board.overpass(road) !== undefined)
        })
        expect(found).toBe(true)
    })
})
