import { describe, expect, it } from 'vitest'
import { tableLayout, type TrickPlace } from './tableLayout.js'

const SeatCounts = [2, 3, 4, 5, 6, 7]

// A card's height for its width, and the share of each a corner index takes.
const CardHeight = 1.5
const Index = 0.2

function corner({ x, y }: TrickPlace, side: 1 | -1) {
    return {
        x: x + side * (0.5 - Index / 2),
        y: (y + side * (0.5 - Index / 2)) * CardHeight
    }
}

function covers(card: TrickPlace, point: { x: number; y: number }): boolean {
    return (
        Math.abs(point.x - card.x) < 0.5 && Math.abs(point.y - card.y * CardHeight) < CardHeight / 2
    )
}

describe('tableLayout', () => {
    it.each(SeatCounts)('has a seat and a place in the trick for each of %i', (seats) => {
        const { others, trick } = tableLayout(seats)
        expect(others).toHaveLength(seats - 1)
        expect(trick).toHaveLength(seats)
    })

    it.each(
        SeatCounts.flatMap((seats) => [
            { seats, narrow: false },
            { seats, narrow: true }
        ])
    )('lays $seats seats out alike on both sides, narrow $narrow', ({ seats, narrow }) => {
        const { others, trick } = tableLayout(seats, narrow)
        const mirrored = { left: 'right', top: 'top', right: 'left' } as const
        others.forEach(({ side, along }, index) => {
            const across = others[others.length - 1 - index]
            expect(across?.side).toBe(mirrored[side])
            expect(across?.along).toBeCloseTo(side === 'top' ? 1 - along : along)
        })
        trick.slice(1).forEach(({ x, y, tilt }, index) => {
            const across = trick[trick.length - 1 - index]
            expect(across?.x).toBeCloseTo(-x)
            expect(across?.y).toBeCloseTo(y)
            expect(across?.tilt).toBeCloseTo(-tilt)
        })
    })

    it.each(SeatCounts)('keeps an index of each of %i cards in view', (seats) => {
        const { trick } = tableLayout(seats)
        trick.forEach((card, index) => {
            const others = trick.filter((_, other) => other !== index)
            const inView = ([-1, 1] as const).some(
                (side) => !others.some((other) => covers(other, corner(card, side)))
            )
            expect(inView, `card ${index}`).toBe(true)
        })
    })

    it.each([5, 6])('moves the neighbours of %i clear of the top seats when narrow', (seats) => {
        const neighbours = (narrow: boolean) => {
            const { others } = tableLayout(seats, narrow)
            return [others[0], others.at(-1)]
        }
        const lowest = tableLayout(7).others
        expect(neighbours(true)).toEqual([lowest[0], lowest.at(-1)])
        expect(neighbours(false)).not.toEqual(neighbours(true))
    })

    it('has no table for one or eight seats', () => {
        expect(() => tableLayout(1)).toThrow()
        expect(() => tableLayout(8)).toThrow()
    })
})
