import { describe, expect, it } from 'vitest'
import {
    BuildingType,
    HydratedEstate,
    noGoods,
    type Building,
    type Placement,
    type Square
} from '@tabletop/antiquity'
import { liftBuilding, liftGrave, putBuilding, putGrave, startRearranging } from './rearranging.js'

const cityId = 'city-1'
const at = (x: number, y: number): Placement => ({ cityId, x, y, turn: 0 })
const square = (x: number, y: number): Square => ({ cityId, x, y })

function cityWith(graves: Square[]): HydratedEstate {
    const market = (id: string, x: number, y: number): Building => ({
        id,
        type: BuildingType.Market,
        manned: false,
        ...at(x, y)
    })
    return new HydratedEstate({
        cityIds: [cityId],
        buildings: [market('a', 0, 0), market('b', 4, 4)],
        graves,
        goods: noGoods()
    })
}

describe('rearranging the cities', () => {
    it('takes the graves on a building along, also when it waits beside the city', () => {
        const estate = cityWith([square(1, 0)])
        const start = startRearranging(estate)
        expect(putBuilding(estate, start, 'a', at(2, 3)).graves).toEqual([square(3, 3)])
        const lifted = liftBuilding(estate, start, 'a')
        expect(lifted.graves).toEqual([])
        expect(putBuilding(estate, lifted, 'a', at(2, 3)).graves).toEqual([square(3, 3)])
    })

    it('leaves behind a grave that was taken off the building', () => {
        const estate = cityWith([square(1, 0)])
        const cleared = putGrave(liftGrave(startRearranging(estate), square(1, 0)), square(6, 0))
        const moved = putBuilding(estate, cleared, 'a', at(2, 3))
        expect(moved.graves).toEqual([square(6, 0)])
        expect(moved.gravesAside).toBe(0)
    })

    it('pushes a building aside with its graves, and a loose grave without', () => {
        const estate = cityWith([square(4, 4), square(5, 3)])
        const pushed = putBuilding(estate, startRearranging(estate), 'a', at(4, 3))
        expect(pushed.places.b).toBeUndefined()
        expect(pushed.gravesAside).toBe(1)
        expect(putBuilding(estate, pushed, 'b', at(0, 0)).graves).toEqual([square(0, 0)])
    })
})
