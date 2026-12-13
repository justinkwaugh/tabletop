import { describe, expect, it } from 'vitest'
import { cellsOf, tableOf } from '@tabletop/great-zimbabwe'
import { SQUARE, squareCentre } from './geometry.js'
import { ritualFixture } from './ritualFixture.js'
import { easedPath, routeLines } from './routeLines.js'

describe('the lines of a ritual', () => {
    it('walk square by square from the monument to the craftsman and on to its resource', () => {
        const { state, offers } = ritualFixture()
        const wood = offers.filter((offer) => offer.good.craftsmanId === 'woodCarver:1')
        const lines = routeLines(tableOf(state), '0,4', wood.slice(0, 1), (id) =>
            state.craftsman(id)
        )
        expect(lines.carried).toHaveLength(1)
        expect(lines.drawn).toHaveLength(1)
        expect(lines.sources).toEqual(['3,2'])
        const [carried] = lines.carried
        expect(carried[0]).toEqual(squareCentre('0,4'))
        expect(carried.length).toBeGreaterThan(2)
        const makerSquares = cellsOf(state.craftsman('woodCarver:1')).map(squareCentre)
        expect(makerSquares).toContainEqual(carried[carried.length - 1])
        expect(makerSquares).toContainEqual(lines.drawn[0][0])
        for (const line of [...lines.carried, ...lines.drawn]) {
            line.slice(1).forEach((point, index) => {
                const before = line[index]
                const step = Math.max(Math.abs(point.x - before.x), Math.abs(point.y - before.y))
                expect(step).toBeLessThanOrEqual(SQUARE)
            })
        }
    })

    it('ease their corners without leaving the squares they pass', () => {
        const path = easedPath(
            [
                { x: 0, y: 0 },
                { x: 100, y: 0 },
                { x: 100, y: 100 }
            ],
            20
        )
        expect(path).toBe('M0 0L80 0Q100 0 100 20L100 100')
    })
})
