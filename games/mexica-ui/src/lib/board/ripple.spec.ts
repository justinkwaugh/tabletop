import { describe, expect, it } from 'vitest'
import { ripplePath } from './ripple.js'

// The x the path ends at: its start plus every relative step along it.
function endOf(path: string): number {
    const [start, ...steps] = path.split(/(?=[qt])/)
    let x = Number(start.slice(1).split(' ')[0])
    for (const step of steps) {
        const numbers = step.slice(1).trim().split(/\s+/).map(Number)
        x += numbers[numbers.length - 2]
    }
    return x
}

describe('ripplePath', () => {
    it('ends at the far bank for a single and a double alike', () => {
        for (const [from, to] of [
            [-6.4, 6.4],
            [-18.8, 18.8]
        ]) {
            expect(endOf(ripplePath(from, to))).toBeCloseTo(to)
        }
    })

    it('draws at least one wave on a short run', () => {
        expect(ripplePath(-2, 2).match(/q/g)).toHaveLength(1)
    })
})
