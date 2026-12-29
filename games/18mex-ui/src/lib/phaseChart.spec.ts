import { expect, it } from 'vitest'
import { PhaseChartMex } from './phaseChart.js'

it('shows the train limits of majors and minors until the minors close', () => {
    expect(PhaseChartMex.phases.map(({ trainLimit }) => trainLimit)).toEqual([
        '3/1',
        '3/1',
        '3',
        '2',
        '2',
        '2',
        '2',
        '2'
    ])
})
