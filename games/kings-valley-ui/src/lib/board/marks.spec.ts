import { describe, expect, it } from 'vitest'
import { Layout } from '@tabletop/kings-valley'
import { armiesLine } from './facing.js'
import { hoverRing } from './marks.js'
import { boardView } from './view.js'

const shapes = (path: string) => path.split('M').length - 1
const startY = (path: string) => Number(/^M\S+ (\S+)/.exec(path)?.[1])

describe('a hanging ring', () => {
    for (const turned of [false, true]) {
        it(`hangs above the floor, its far stud behind the piece${turned ? ', turned' : ''}`, () => {
            const view = boardView(Layout.MoonLabyrinth, false, turned, false, 'throne')
            const cell = view.geometry.valley
            const ring = hoverRing(view, cell, 0.42, 0.23, 0.075, armiesLine(view), 4)
            expect(shapes(ring.back.studs)).toBe(1)
            expect(shapes(ring.front.studs)).toBe(3)
            expect(ring.back.ring).toMatch(/ 0 0 1 /)
            expect(ring.front.ring).toMatch(/ 0 0 0 /)
            expect(startY(ring.front.ring)).toBeCloseTo(view.centre(cell).y - view.lift(0.23), 1)
            expect(startY(ring.front.ring)).toBeLessThan(view.centre(cell).y)
        })
    }

    it('lies whole over the piece seen from straight above', () => {
        const view = boardView(Layout.MoonLabyrinth, true, false, false, 'throne')
        const cell = view.geometry.valley
        const ring = hoverRing(view, cell, 0.42, 0.23, 0.075, armiesLine(view), 4)
        expect(ring.back).toEqual({ ring: '', studs: '' })
        expect(shapes(ring.front.studs)).toBe(4)
        expect(ring.front.ring.match(/A/g)).toHaveLength(2)
    })
})
