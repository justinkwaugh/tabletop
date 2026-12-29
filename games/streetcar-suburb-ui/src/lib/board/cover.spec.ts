import { describe, expect, it } from 'vitest'
import { TOWN } from '@tabletop/streetcar-suburb'
import { coverOf, crosses } from './cover.js'
import { PROJECTIONS } from './looks.js'
import { boardView } from './view.js'

const cell = TOWN.cellNamed('D3')
const WIDTH = 4

// How many of its own lot's streets a building of so many storeys stands before.
function covered(height: number, topDown: boolean): number {
    const view = boardView(topDown)
    const at = view.centre(cell)
    const { box } = coverOf(height, PROJECTIONS[topDown ? 'top' : 'tilt'])
    return TOWN.edgesOf(cell).filter((edge) => {
        const [a, b] = view.edgeEnds(edge).map(({ x, y }) => ({ x: x - at.x, y: y - at.y }))
        return crosses(box, a, b, WIDTH)
    }).length
}

describe('what a building covers', () => {
    it('is its lot’s two far streets once tilted, never the near ones or those at its sides', () => {
        for (const height of [1, 2, 3]) expect(covered(height, false)).toBe(2)
    })

    it('is nothing of its own streets for a low building seen from above', () => {
        expect(covered(1, true)).toBe(0)
    })

    it('reaches higher with each storey', () => {
        const tops = [1, 2, 3].map((height) => coverOf(height, PROJECTIONS.tilt).box.y)
        expect(tops).toEqual(tops.toSorted((a, b) => b - a))
        expect(new Set(tops).size).toBe(3)
    })

    it('leaves out a bed for each storey', () => {
        for (const height of [1, 2, 3]) {
            expect(coverOf(height, PROJECTIONS.tilt).clear.match(/M/g)).toHaveLength(height + 1)
        }
    })
})

describe('crosses', () => {
    const box = { x: 0, y: 0, width: 10, height: 10 }

    it('finds a stretch passing through with both ends outside', () => {
        expect(crosses(box, { x: -5, y: 5 }, { x: 15, y: 5 }, 1)).toBe(true)
    })

    it('misses a slanting stretch that passes its corner by', () => {
        expect(crosses(box, { x: -8, y: 4 }, { x: 4, y: -8 }, 1)).toBe(false)
    })

    it('counts the stroke’s own width', () => {
        const beside = [
            { x: 11, y: 0 },
            { x: 11, y: 10 }
        ] as const
        expect(crosses(box, ...beside, 1)).toBe(false)
        expect(crosses(box, ...beside, 3)).toBe(true)
    })
})
