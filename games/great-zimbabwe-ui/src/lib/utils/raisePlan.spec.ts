import { describe, expect, it } from 'vitest'
import { monumentPress, pressedPlan } from './raisePlan.js'
import { craftsmanPart, resourcePart } from './ritualPlan.js'

describe('the presses of a plan', () => {
    it('take monuments in, in the order pressed, and out again', () => {
        const presses = ['1,1', '4,2', '1,1', '6,6', '1,1'].map(monumentPress)
        expect(pressedPlan(presses).cells).toEqual(['4,2', '6,6', '1,1'])
    })

    it('leave a part out, and bring it back on a second press', () => {
        const potter = craftsmanPart('potter@2,2')
        const clay = resourcePart('2,3')
        const plan = pressedPlan([monumentPress('1,1'), potter, clay, potter])
        expect(plan.cells).toEqual(['1,1'])
        expect([...plan.avoided]).toEqual([clay])
    })
})
