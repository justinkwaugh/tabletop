import { Prng } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { Planners } from '../testing/planners.js'
import { Table } from '../testing/table.js'

describe('players who plan ahead', () => {
    it.each([3, 4, 5])(
        '%i of them get through their turns',
        (count) => {
            const planners = new Planners(
                new Table(count, count + 100, { map: 'random-medium' }),
                new Prng({ seed: count, invocations: 0 })
            )
            planners.playUntil(9)
            expect(planners.table.state.turn).toBe(9)
            expect(planners.played).toBeGreaterThan(0)
            expect(planners.handedBack).toBeGreaterThan(0)
        },
        60000
    )
})
