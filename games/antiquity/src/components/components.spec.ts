import { addAxial } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { BUILDINGS, BUILDING_TYPES, BuildingType } from './buildings.js'
import { canPayWith, possiblePayments, shortfall, suggestedPayment } from './costs.js'
import { Good } from './goods.js'
import { HOUSE_COUNT, houseCost } from './houses.js'
import { cornerTiles, tileCenters } from './layouts.js'
import { TILE_IDS, TILE_PAIRS, tileHexes } from './tiles.js'
import { printedMap } from '../model/map.js'
import { buildingOffsets, footprint } from '../model/estate.js'
import { goods } from '../testing/position.js'

describe('map tiles', () => {
    it.each(TILE_IDS)('tile %s has 61 hexes, two of them for exploring', (tileId) => {
        const hexes = tileHexes(tileId)
        expect(hexes).toHaveLength(61)
        expect(hexes.filter(({ explorable }) => explorable)).toHaveLength(2)
    })

    it('prints every map on one tile side', () => {
        expect(TILE_PAIRS.flat().toSorted()).toEqual([...TILE_IDS])
    })

    it.each([2, 3, 4])('lays the tiles for %i players edge to edge', (count) => {
        const centers = tileCenters(count)
        expect(centers).toHaveLength(count * 2)
        const map = printedMap(
            centers.map((center) => ({ tileId: '1' as const, rotation: 0 as const, center }))
        )
        expect(map.hexes.size).toBe(count * 2 * 61)
        const reached = new Set(['0,0'])
        for (const hex of reached) for (const next of map.adjacent(hex)) reached.add(next)
        expect(reached.size).toBe(map.hexes.size)
    })

    it.each([
        { count: 2, corners: [0, 3] },
        { count: 3, corners: [0, 3, 5] },
        { count: 4, corners: [0, 2, 5, 7] }
    ])('starts $count players on the corners, wherever the map lies', ({ count, corners }) => {
        const centers = tileCenters(count)
        expect(cornerTiles(centers)).toEqual(corners)
        const elsewhere = centers.map((center) => addAxial(center, { q: -7, r: 12 })).reverse()
        expect(
            cornerTiles(elsewhere)
                .map((tile) => centers.length - 1 - tile)
                .sort()
        ).toEqual(corners)
    })
})

describe('buildings', () => {
    it('covers the squares of the player aid', () => {
        const size = (type: BuildingType) => buildingOffsets({ type }, 0).length
        expect(size(BuildingType.Dump)).toBe(9)
        expect(size(BuildingType.Alchemy)).toBe(8)
        expect(size(BuildingType.Cathedral)).toBe(6)
        expect(size(BuildingType.Brewery)).toBe(5)
        expect(size(BuildingType.CartShop)).toBe(3)
        expect(BUILDING_TYPES.filter((type) => BUILDINGS[type].faculty)).toHaveLength(4)
    })

    it('turns without being flipped over', () => {
        const drawn = (turn: 0 | 1 | 2 | 3) => {
            const type = BuildingType.Brewery
            const { width, height } = footprint({ type }, turn)
            const squares = buildingOffsets({ type }, turn)
            return Array.from({ length: height }, (_row, y) =>
                Array.from({ length: width }, (_column, x) =>
                    squares.some((square) => square.x === x && square.y === y) ? 'X' : '.'
                ).join('')
            )
        }
        expect(drawn(0)).toEqual(['XXXX', 'X...'])
        expect(drawn(1)).toEqual(['XX', '.X', '.X', '.X'])
        expect(drawn(2)).toEqual(['...X', 'XXXX'])
        expect(drawn(3)).toEqual(['X.', 'X.', 'X.', 'XX'])
    })
})

describe('costs', () => {
    it('has twenty houses, the first four free', () => {
        expect(HOUSE_COUNT).toBe(20)
        expect([1, 2, 3, 4].map(houseCost)).toEqual([{}, {}, {}, {}])
        expect(houseCost(17)).toEqual({ food: 2, luxury: 3, varied: true })
    })

    it('asks for different goods where the cost says so', () => {
        const cost = houseCost(7)
        const held = goods({ grain: 3, fish: 1 })
        expect(canPayWith(cost, [Good.Grain, Good.Grain], held)).toBeDefined()
        expect(canPayWith(cost, [Good.Grain, Good.Fish], held)).toBeUndefined()
        expect(shortfall(cost, goods({ grain: 3 })).food).toBe(1)
        expect(possiblePayments(cost, goods({ grain: 3, fish: 1, sheep: 1 }))).toHaveLength(3)
    })

    it('suggests paying with plenty rather than with a last seed', () => {
        expect(suggestedPayment({ food: 1 }, goods({ grain: 1, fish: 3 }))).toEqual([Good.Fish])
    })
})
