import { describe, expect, it } from 'vitest'
import { Good, type Offer, type Sale } from '@tabletop/food-chain-magnate'
import { placeTag, saleSum, tieNote, wantedGoods } from './deliveryTags.js'

const MAP = { x: 0, y: 0, width: 800, height: 800 }
const SIZE = { width: 100, height: 40 }

function offer(playerId: string, price: number, distance: number, waitresses: number): Offer {
    const at = { x: 0, y: 0 }
    return { playerId, price, distance, waitresses, route: { from: at, road: [], to: at } }
}

describe('where a delivery tag stands', () => {
    it('stands above its piece, centered', () => {
        const piece = { x: 400, y: 400, width: 80, height: 80 }
        expect(placeTag(piece, SIZE, [], MAP)).toEqual({ ...SIZE, x: 390, y: 357 })
    })

    it('goes below when the piece is at the top of the map', () => {
        const piece = { x: 400, y: 0, width: 80, height: 80 }
        expect(placeTag(piece, SIZE, [], MAP)).toEqual({ ...SIZE, x: 390, y: 83 })
    })

    it('keeps off a tag that is already there', () => {
        const piece = { x: 400, y: 400, width: 80, height: 80 }
        const first = placeTag(piece, SIZE, [], MAP)
        expect(placeTag(piece, SIZE, [first], MAP)).toEqual({ ...SIZE, x: 390, y: 483 })
    })

    it('stays on the map at its edge', () => {
        const piece = { x: 0, y: 400, width: 40, height: 40 }
        expect(placeTag(piece, SIZE, [], MAP).x).toBe(0)
    })
})

describe('how a tie is told', () => {
    it('says nothing when the sums differ', () => {
        expect(tieNote([offer('a', 9, 3, 1), offer('b', 10, 4, 0)])).toBeUndefined()
    })

    it('counts the waitresses that settled it', () => {
        expect(tieNote([offer('a', 9, 3, 2), offer('b', 10, 2, 0), offer('c', 8, 4, 1)])).toBe(
            'waitresses 2–1'
        )
    })

    it('falls back on the order of play', () => {
        expect(tieNote([offer('a', 9, 3, 1), offer('b', 10, 2, 1), offer('c', 10, 5, 4)])).toBe(
            'plays first'
        )
    })
})

describe('what a house wanted', () => {
    it('counts each kind once', () => {
        const demand = { burger: 2, pizza: 0, soda: 0, lemonade: 1, beer: 0 }
        expect(wantedGoods(demand)).toEqual([
            { good: Good.Burger, count: 2 },
            { good: Good.Lemonade, count: 1 }
        ])
    })
})

describe('how a sale adds up', () => {
    const sale: Sale = {
        house: 8,
        demand: { burger: 2, pizza: 0, soda: 0, lemonade: 0, beer: 1 },
        garden: true,
        offers: [offer('a', 10, 2, 0)],
        playerId: 'a',
        bonus: { burger: 5, pizza: 0, soda: 0, lemonade: 0, beer: 0 },
        income: 70
    }

    it('splits the price of the items from what milestones added', () => {
        expect(saleSum(sale)).toEqual({
            items: 3,
            price: 10,
            garden: true,
            bonuses: [{ good: Good.Burger, count: 2, each: 5 }]
        })
    })

    it('has nothing to add up for one item at its price', () => {
        const demand = { burger: 0, pizza: 0, soda: 0, lemonade: 0, beer: 1 }
        expect(saleSum({ ...sale, demand, garden: false, income: 10 })).toBeUndefined()
    })

    it('has nothing to add up when nobody served', () => {
        expect(saleSum({ ...sale, playerId: undefined, offers: [], income: 0 })).toBeUndefined()
    })
})
