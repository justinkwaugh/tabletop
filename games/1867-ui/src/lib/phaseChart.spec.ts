import { expect, it } from 'vitest'
import { PhaseChart1867 } from './phaseChart.js'

it('shows the train limits of majors and minors in each phase', () => {
    expect(PhaseChart1867.phases.map(({ trainLimit }) => trainLimit)).toEqual([
        '2',
        '4/2',
        '3/1',
        '3/1',
        '2/1',
        '2/1',
        '2'
    ])
})
