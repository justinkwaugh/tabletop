import { expect, it } from 'vitest'
import { earningsMark, runEarningsMark } from './earningsMark.js'
import { recordedDistribution, recordedRun } from './earnings.fixture.js'

it('marks a withheld or half-paid payout and leaves a full one, topped up or not, unmarked', () => {
    expect(earningsMark({ choice: 'withhold' })).toBe('withheld')
    expect(earningsMark({ choice: 'half-pay' })).toBe('half-paid')
    expect(earningsMark({ choice: 'pay' })).toBeUndefined()
    expect(earningsMark({ choice: 'top-up' })).toBeUndefined()
})

it('marks a payout split when the revenue decided apart went another way than the rest', () => {
    expect(earningsMark({ choice: 'pay', separateChoice: 'withhold' })).toBe('split')
    expect(earningsMark({ choice: 'withhold', separateChoice: 'pay' })).toBe('split')
    expect(earningsMark({ choice: 'half-pay', separateChoice: 'pay' })).toBe('split')
    expect(earningsMark({ choice: 'withhold', separateChoice: 'withhold' })).toBe('withheld')
    expect(earningsMark({ choice: 'pay', separateChoice: 'top-up' })).toBeUndefined()
})

it('reads an earlier run’s mark from the distribution before the company’s next run', () => {
    const first = recordedRun('r1', 'R')
    const second = recordedRun('r2', 'R')
    const actions = [
        first,
        recordedDistribution('d1', 'R', 'half-pay'),
        recordedRun('s1', 'S'),
        recordedDistribution('e1', 'S', 'withhold'),
        second,
        recordedDistribution('d2', 'R', 'pay', 'withhold')
    ]
    expect(runEarningsMark(actions, first)).toBe('half-paid')
    expect(runEarningsMark(actions, second)).toBe('split')
})

it('ignores a distribution recorded outside an operating round, as the payouts do', () => {
    const withheld = recordedDistribution('d1', 'R', 'withhold')
    const { round: _, ...metadata } = withheld.metadata!
    const run = recordedRun('r1', 'R')
    const unrounded = { ...withheld, metadata }
    expect(runEarningsMark([run, unrounded], run)).toBeUndefined()
})
