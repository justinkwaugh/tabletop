import { describe, expect, it } from 'vitest'
import { BuildingType, HydratedEstate, noGoods, type Building } from '@tabletop/antiquity'
import { layOutCities } from './cityRows.js'
import { fittingPlaces, placeAt, turnedPlace } from './placing.js'

const ROOM = { width: 740, height: 760, gap: 24, heading: 24, largestSquare: 90 }

describe('the cities on the table', () => {
    it.each([
        [[7], 90],
        [[7, 6], 55],
        [[7, 6, 6], 50],
        [[7, 6, 6, 6], 50]
    ])('gives %j squares of at least %i pixels in a 1440 pixel window', (sizes, least) => {
        const layout = layOutCities(sizes, ROOM)
        expect(layout.square).toBeGreaterThanOrEqual(least)
        expect(layout.width).toBeLessThanOrEqual(ROOM.width + 0.01)
        expect(layout.height).toBeLessThanOrEqual(ROOM.height + 0.01)
        expect(layout.spots).toHaveLength(sizes.length)
    })
})

function estate(buildings: Building[] = []): HydratedEstate {
    return new HydratedEstate({
        cityIds: ['city-1'],
        buildings,
        graves: [],
        goods: noGoods()
    })
}

describe('placing a piece', () => {
    const cart = { type: BuildingType.CartShop }

    it('covers the square pointed at', () => {
        const places = fittingPlaces(estate().emptySquares(), cart)
        for (const aim of [
            { cityId: 'city-1', x: 0.5, y: 0.5 },
            { cityId: 'city-1', x: 6.5, y: 6.5 },
            { cityId: 'city-1', x: 3.2, y: 4.8 }
        ]) {
            const placement = placeAt(places, 0, aim)
            const place = places.find((candidate) => candidate.placement === placement)
            expect(place?.covers).toContain(`city-1:${Math.floor(aim.x)},${Math.floor(aim.y)}`)
        }
    })

    it('turns a piece in hand when it only fits that way', () => {
        const dump = (x: number, y: number, id: string): Building => ({
            id,
            type: BuildingType.Dump,
            manned: false,
            cityId: 'city-1',
            x,
            y,
            turn: 0
        })
        const full = estate([dump(0, 0, 'a'), dump(3, 0, 'b'), dump(0, 3, 'c'), dump(3, 3, 'd')])
        const places = fittingPlaces(full.emptySquares(), { type: BuildingType.Explorer })
        expect(placeAt(places, 0, { cityId: 'city-1', x: 6.5, y: 2.5 })?.turn).toBe(1)
        expect(placeAt(places, 0, { cityId: 'city-1', x: 1.5, y: 1.5 })).toBeUndefined()
    })

    it('goes through all four turns and back to the first', () => {
        const places = fittingPlaces(estate().emptySquares(), cart)
        const pivot = { cityId: 'city-1', x: 3.5, y: 3.5 }
        const first = placeAt(places, 0, pivot)
        let placement = first
        const turns: number[] = []
        for (let step = 0; step < 4 && placement; step++) {
            placement = turnedPlace(places, placement, pivot)
            if (placement) turns.push(placement.turn)
        }
        expect(turns).toEqual([1, 2, 3, 0])
        expect(placement).toEqual(first)
    })
})
