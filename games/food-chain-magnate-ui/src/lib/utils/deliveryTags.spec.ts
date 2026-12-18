import { describe, expect, it } from 'vitest'
import { Good, Menu, noGoods, type Offer, type Sale } from '@tabletop/food-chain-magnate'
import {
    decidedBy,
    placeTag,
    quoteLine,
    saleSum,
    straddleTag,
    tieNote,
    wantedGoods
} from './deliveryTags.js'

const MAP = { x: 0, y: 0, width: 800, height: 800 }
const SIZE = { width: 100, height: 40 }

function offer(playerId: string, price: number, distance: number, waitresses: number): Offer {
    const at = { x: 0, y: 0 }
    return {
        playerId,
        menu: Menu.Asked,
        kimchi: false,
        price,
        distance,
        nearer: 0,
        waitresses,
        route: { from: at, road: [], to: at }
    }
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

describe('a tag across the edge of its piece', () => {
    const piece = { x: 400, y: 400, width: 80, height: 80 }

    it('lies half on the piece and half off, centered', () => {
        expect(straddleTag(piece, SIZE, 'bottom', MAP)).toEqual({ ...SIZE, x: 390, y: 460 })
        expect(straddleTag(piece, SIZE, 'top', MAP)).toEqual({ ...SIZE, x: 390, y: 380 })
    })

    it('covers no more than a quarter of the piece when the tag is tall', () => {
        const tall = { width: 100, height: 60 }
        expect(straddleTag(piece, tall, 'bottom', MAP)).toEqual({ ...tall, x: 390, y: 460 })
        expect(straddleTag(piece, tall, 'top', MAP)).toEqual({ ...tall, x: 390, y: 360 })
    })

    it('stays on the map at its edge', () => {
        const corner = { x: 0, y: 0, width: 80, height: 80 }
        expect(straddleTag(corner, SIZE, 'top', MAP)).toEqual({ ...SIZE, x: 0, y: 0 })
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

    it('goes by the sum less the steps a chain is nearer', () => {
        const near = { ...offer('a', 10, 4, 0), nearer: 1 }
        expect(tieNote([near, offer('b', 10, 3, 0)])).toBe('plays first')
    })

    it('is won by a movie star before any waitress', () => {
        const star = { ...offer('a', 10, 3, 0), billing: 2 }
        expect(tieNote([star, offer('b', 10, 3, 3)])).toBe('movie star')
    })

    it('is no tie with a chain the house likes less', () => {
        const kimchi = { ...offer('a', 10, 3, 0), kimchi: true }
        expect(tieNote([kimchi, offer('b', 10, 3, 2)])).toBeUndefined()
        expect(decidedBy([kimchi, offer('b', 8, 1, 2)])).toBe(
            'Kimchi won it: a house prefers a chain that serves kimchi with its order.'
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
        const demand = { ...noGoods(), burger: 2, lemonade: 1 }
        expect(wantedGoods(demand)).toEqual([
            { good: Good.Burger, count: 2 },
            { good: Good.Lemonade, count: 1 }
        ])
    })
})

describe('how a sale adds up', () => {
    const sale: Sale = {
        house: 8,
        demand: { ...noGoods(), burger: 2, beer: 1 },
        garden: true,
        park: false,
        offers: [offer('a', 10, 2, 0)],
        playerId: 'a',
        served: { ...noGoods(), burger: 2, beer: 1 },
        bonus: { ...noGoods(), burger: 5 },
        fries: 0,
        income: 70,
        coffees: [],
        coffeePassedUp: []
    }

    it('splits the price of the items from what milestones added', () => {
        expect(saleSum(sale)).toEqual({
            items: 3,
            price: 10,
            factor: { times: 2, why: 'garden' },
            bonuses: [{ good: Good.Burger, count: 2, each: 5 }],
            fries: 0
        })
    })

    it('counts what was handed over, and trebles it for a garden beside a park', () => {
        const served = { ...noGoods(), sushi: 3, kimchi: 1 }
        expect(saleSum({ ...sale, served, park: true, fries: 10 })).toMatchObject({
            items: 4,
            factor: { times: 3, why: 'garden + park' },
            fries: 10
        })
    })

    it('has nothing to add up for one item at its price', () => {
        const demand = { ...noGoods(), beer: 1 }
        expect(
            saleSum({ ...sale, demand, served: demand, garden: false, income: 10 })
        ).toBeUndefined()
    })

    it('has nothing to add up when nobody served', () => {
        expect(saleSum({ ...sale, playerId: undefined, offers: [], income: 0 })).toBeUndefined()
    })
})

describe('a quote set as type', () => {
    it('runs price, distance and sum in a row, signs between them', () => {
        const line = quoteLine('$10', 2, 0, '12')
        expect(line.parts.map((part) => part.text)).toEqual(['$10', '+', '2', '=', '12'])
        expect(line.parts.map((part) => part.size)).toEqual([13, 11, 13, 11, 13])
        expect(
            line.parts.every((part, index) => index === 0 || part.x > line.parts[index - 1].x)
        ).toBe(true)
        expect(line.width).toBeCloseTo(68.6)
    })

    it('takes the steps nearer off as a term of their own', () => {
        const line = quoteLine('$10', 2, 2, '10')
        expect(line.parts.map((part) => part.text)).toEqual(['$10', '+', '2', '−', '2', '=', '10'])
        expect(line.width).toBeGreaterThan(quoteLine('$10', 2, 0, '10').width)
    })
})
