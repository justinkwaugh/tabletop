import { describe, expect, it } from 'vitest'
import { hopArc } from './hopArc.js'

function controlOf(path: string): number[] {
    return path.split('Q')[1].split(' ')[0].split(',').map(Number)
}

describe('hopArc', () => {
    it('rises above the middle of a level hop, topping out at the lift halfway', () => {
        expect(controlOf(hopArc({ x: 0, y: 0 }, { x: 100, y: 0 }, 20, 10).path)).toEqual([50, -40])
    })

    it('rises straight up whichever way it goes, never to the side', () => {
        expect(controlOf(hopArc({ x: 0, y: 0 }, { x: 0, y: 100 }, 20, 10).path)).toEqual([0, 10])
        expect(controlOf(hopArc({ x: 0, y: 100 }, { x: 0, y: 0 }, 20, 10).path)).toEqual([0, 10])
    })

    it('stops its ends short of the points by the inset, the arrowhead at the end', () => {
        const { path, head } = hopArc({ x: 0, y: 0 }, { x: 100, y: 0 }, 20, 10, 5)
        expect(path.startsWith('M5,0Q')).toBe(true)
        expect(head.startsWith('M95,0L')).toBe(true)
    })
})
