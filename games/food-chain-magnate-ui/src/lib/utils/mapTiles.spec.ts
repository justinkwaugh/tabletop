import { Axis, Good } from '@tabletop/food-chain-magnate'
import { describe, expect, it } from 'vitest'
import { parkArtCorners, tileGround } from './mapTiles.js'

describe('tileGround', () => {
    it('reads the roads, the drinks and the overpass of a tile', () => {
        const { ground, houses } = tileGround(2, 0)
        expect(ground.roads).toHaveLength(9)
        expect(ground.drinks).toEqual([
            { cell: { x: 0, y: 1 }, good: Good.Lemonade },
            { cell: { x: 3, y: 4 }, good: Good.Beer }
        ])
        expect(ground.bridges).toEqual([{ cell: { x: 2, y: 2 }, axis: Axis.Row }])
        expect(houses).toEqual([])
    })

    it('turns the house and its garden with the tile', () => {
        const upright = tileGround(21, 0).houses
        expect(upright).toEqual([
            {
                house: 25,
                apartment: false,
                cells: [
                    { x: 0, y: 1 },
                    { x: 1, y: 1 },
                    { x: 0, y: 2 },
                    { x: 1, y: 2 }
                ],
                gardenCells: [
                    { x: 0, y: 3 },
                    { x: 1, y: 3 }
                ]
            }
        ])
        const turned = tileGround(21, 1)
        expect(turned.houses[0].cells).not.toEqual(upright[0].cells)
        expect(tileGround(2, 1).ground.bridges[0].axis).toBe(Axis.Column)
    })

    it('counts every square of the tile once', () => {
        const { ground, houses } = tileGround(21, 0)
        const drawn =
            ground.roads.length +
            ground.lots.length +
            ground.parks.length +
            ground.drinks.length +
            houses.reduce((sum, house) => sum + house.cells.length + house.gardenCells.length, 0)
        expect(drawn).toBe(25)
    })
})

describe('parkArtCorners', () => {
    it('finds the top left square of each printed park', () => {
        const { ground } = tileGround(26, 0)
        expect(parkArtCorners(ground.parks)).toEqual([
            { x: 0, y: 0 },
            { x: 3, y: 3 }
        ])
    })
})
