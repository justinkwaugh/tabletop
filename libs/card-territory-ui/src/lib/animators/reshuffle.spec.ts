import { describe, expect, it } from 'vitest'
import { packOf, packPose, RESHUFFLE_TIME, reshuffles, showsFace } from './reshuffle.js'

const piles = (remaining: number, discard: number[]) => ({ deck: { remaining }, discard })
const spot = (x: number) => ({ x, y: 40, width: 60, height: 90, turn: 0, squash: 1 })

describe('reshuffles', () => {
    const drew = { spent: [], takesBack: false }

    it('is any draw that takes up the discards, however many the deck is left with', () => {
        expect(reshuffles(piles(1, [1, 2, 3, 4, 5]), piles(3, []), drew)).toBe(true)
        expect(reshuffles(piles(1, [1, 2]), piles(1, []), drew)).toBe(true)
        expect(reshuffles(piles(1, [1, 2]), piles(0, []), drew)).toBe(true)
        expect(reshuffles(piles(0, [1, 2]), piles(0, []), drew)).toBe(true)
    })

    it('leaves a card still in use, or discarded again at once, on the pile', () => {
        expect(reshuffles(piles(0, [1, 2, 3]), piles(2, [2]), drew)).toBe(true)
        // The Fool stays on the discard pile while it is in use.
        expect(reshuffles(piles(1, [0, 2]), piles(0, [0]), drew)).toBe(true)
    })

    it('takes in the cards spent for the draw, whatever lay there before', () => {
        const spent = { spent: [8, 9], takesBack: false }
        expect(reshuffles(piles(0, []), piles(1, []), spent)).toBe(true)
        expect(reshuffles(piles(1, []), piles(1, []), spent)).toBe(true)
        expect(reshuffles(piles(5, []), piles(4, [8, 9]), spent)).toBe(false)
    })

    it('is no plain draw, nor discards taken back', () => {
        expect(reshuffles(piles(5, [1, 2]), piles(2, [1, 2]), drew)).toBe(false)
        expect(reshuffles(piles(5, []), piles(2, []), drew)).toBe(false)
        const back = { spent: [], takesBack: true }
        expect(reshuffles(piles(5, [1, 2]), piles(5, []), back)).toBe(false)
    })
})

describe('the pack shuffled', () => {
    it('is the top few cards of the discards, the top one first', () => {
        expect(packOf([7, 8, 9])).toEqual([9, 8, 7])
        const many = packOf(Array.from({ length: 50 }, (_, card) => card))
        expect(many[0]).toBe(49)
        expect(many.length).toBeLessThan(15)
    })

    it.each([1, 2, 7, 10])('goes from the discards face up to the deck face down: %i', (count) => {
        for (let index = 0; index < count; index++) {
            const start = packPose(index, count, 0, spot(0), spot(70))
            expect(start).toMatchObject({ width: 60, height: 90, over: 1 })
            expect(start.x).toBeCloseTo(70)
            expect(start.y).toBeCloseTo(40)
            expect(start.turn).toBeCloseTo(0)
            const end = packPose(index, count, RESHUFFLE_TIME, spot(0), spot(70))
            expect(end.x).toBeCloseTo(0)
            expect(end.y).toBeCloseTo(40)
            expect(end.turn).toBeCloseTo(0)
            expect(end.over).toBe(-1)
        }
    })

    it('draws the face of the top card of each half', () => {
        const faces = (count: number) =>
            Array.from({ length: count }, (_, index) => index).filter((i) => showsFace(i, count))
        expect(faces(10)).toEqual([0, 5])
        expect(faces(7)).toEqual([0, 4])
        expect(faces(1)).toEqual([0])
        // The top discard shows until two spent cards land on it.
        expect(showsFace(2, 10, 2)).toBe(true)
    })

    it('shows the top discard over the others as it starts', () => {
        const z = [0, 1, 2, 3].map((index) => packPose(index, 4, 0, spot(0), spot(70)).z)
        expect(z).toEqual(z.toSorted((a, b) => b - a))
    })
})
