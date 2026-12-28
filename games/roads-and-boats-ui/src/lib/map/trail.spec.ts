// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { arrowAlong } from './trail.js'

const numbers = (path: string) => path.match(/-?[\d.]+/g)?.map(Number) ?? []

describe('the arrow along a trail', () => {
    it('ends clear of the piece it leads to, its head behind its tip', () => {
        const arrow = arrowAlong([
            { x: 0, y: 0 },
            { x: 200, y: 0 },
            { x: 400, y: 0 }
        ])
        if (!arrow) throw Error('There is room for one')
        const [tipX, tipY, leftX, leftY, rightX, rightY] = numbers(arrow.head)
        expect([tipX, tipY]).toEqual([334, 0])
        expect([leftX, rightX]).toEqual([284, 284])
        expect(leftY).toBeCloseTo(-rightY)
        expect(numbers(arrow.shaft).slice(-2)).toEqual([284, 0])
    })

    it('turns with the way', () => {
        const arrow = arrowAlong([
            { x: 0, y: 0 },
            { x: 0, y: 300 }
        ])
        expect(numbers(arrow?.head ?? '').slice(0, 2)).toEqual([0, 234])
    })

    it('is left out where there is no room for its head', () => {
        expect(arrowAlong([{ x: 0, y: 0 }])).toBeUndefined()
        expect(
            arrowAlong([
                { x: 0, y: 0 },
                { x: 20, y: 0 }
            ])
        ).toBeUndefined()
    })
})
