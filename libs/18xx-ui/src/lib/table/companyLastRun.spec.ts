import { expect, it } from 'vitest'
import { companyLastRun } from './companyLastRun.js'
import { recordedDistribution, recordedRun } from '../earnings/earnings.fixture.js'

it('marks a company’s last run once the shown actions record its distribution', () => {
    const actions = [
        recordedRun('r1', 'R'),
        recordedDistribution('d1', 'R', 'withhold'),
        recordedRun('s1', 'S'),
        recordedDistribution('e1', 'S', 'half-pay'),
        recordedRun('r2', 'R'),
        recordedDistribution('d2', 'R', 'pay')
    ]
    expect(companyLastRun(actions, 1, 'R')).toEqual({ run: actions[0], mark: undefined })
    expect(companyLastRun(actions, 2, 'R')).toEqual({ run: actions[0], mark: 'withheld' })
    expect(companyLastRun(actions, 3, 'S')).toEqual({ run: actions[2], mark: undefined })
    expect(companyLastRun(actions, 4, 'S')).toEqual({ run: actions[2], mark: 'half-paid' })
    expect(companyLastRun(actions, 6, 'R')).toEqual({ run: actions[4], mark: undefined })
    expect(companyLastRun(actions, 5, 'B')).toBeUndefined()
})
