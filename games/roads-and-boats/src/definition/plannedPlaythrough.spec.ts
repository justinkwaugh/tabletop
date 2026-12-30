import { Prng } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { Planners } from '../testing/planners.js'
import { Table } from '../testing/table.js'

describe('players who plan ahead', () => {
    // With these seeds somebody is asked about their bricks at every table.
    it.each([
        [3, 4],
        [4, 6],
        [5, 9]
    ])(
        '%i of them get through their turns',
        (count, seed) => {
            const planners = new Planners(
                new Table(count, 100 + seed, { map: 'random-medium' }),
                new Prng({ seed, invocations: 0 })
            )
            planners.playUntil(9)
            expect(planners.table.state.turn).toBe(9)
            expect(planners.played).toBeGreaterThan(0)
            expect(planners.handedBack).toBeGreaterThan(0)
            expect(planners.bricksPlayed).toBeGreaterThan(0)
            expect(planners.askedAtWonder).toBeGreaterThan(0)
        },
        60000
    )
})
