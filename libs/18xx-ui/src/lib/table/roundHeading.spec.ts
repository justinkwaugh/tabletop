import { expect, it } from 'vitest'
import type { EighteenXXState } from '@tabletop/18xx'
import { historyStateFixture } from './history.fixture.js'
import { currentRoundHeading, roundLabel } from './roundHeading.js'

type OperatingSet = NonNullable<EighteenXXState['operatingSet']>

function closedStockRound(number: number, operatingSet?: OperatingSet): EighteenXXState {
    const state = historyStateFixture()
    return {
        ...state,
        machineState: 'StartingOperatingSet',
        stockRound: { ...state.stockRound, number, completed: true },
        operatingSet
    }
}

function set(number: number, completed: boolean): OperatingSet {
    return {
        number,
        roundNumber: 2,
        roundCount: 2,
        companyOrder: [],
        completedCompanyIds: [],
        privateIncomePaid: true,
        completed
    }
}

it('heads the first stock round once it closes, before any operating set starts', () => {
    expect(roundLabel(currentRoundHeading(closedStockRound(1)))).toBe('SR 1')
})

it('heads a stock round once it closes, before its operating set replaces the last one', () => {
    expect(roundLabel(currentRoundHeading(closedStockRound(2, set(1, true))))).toBe('SR 2')
})

it('heads the operating round under way with its place in the set', () => {
    const heading = currentRoundHeading(closedStockRound(2, set(2, false)))
    expect(roundLabel(heading)).toBe('OR 2.2')
    expect(heading.roundCount).toBe(2)
})
