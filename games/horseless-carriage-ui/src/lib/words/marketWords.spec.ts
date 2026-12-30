import { expect, it } from 'vitest'
import {
    Axis,
    Dimension,
    MachineState,
    type ExpectationsReport
} from '@tabletop/horseless-carriage'
import { entryWords, yearOfLeaving } from './marketWords.js'

function reportOf(...standings: [points: number, lead: number][]): ExpectationsReport {
    const dimensions = [Dimension.Speed, Dimension.Range, Dimension.Safety]
    return {
        axis: Axis.Left,
        scrapped: Dimension.Design,
        minimum: 1,
        introduced: Dimension.Speed,
        startsAt: 0,
        innovations: standings.map(([points, lead], index) => ({
            dimension: dimensions[index],
            points,
            lead
        }))
    }
}

it('says what broke a tie for the place in the market', () => {
    expect(entryWords(reportOf([4, 2], [3, 3], [0, 0]))).toMatch(/most research/)
    expect(entryWords(reportOf([4, 3], [4, 2], [0, 0]))).toMatch(
        /Speed wins the tie.*further ahead/
    )
    expect(entryWords(reportOf([4, 2], [4, 2], [0, 0]))).toMatch(/Speed wins the tie.*higher up/)
})

it('has no spec leave after the last sales', () => {
    const at = (machineState: MachineState, year: number, isLastYear = false) =>
        yearOfLeaving({ result: undefined, machineState, year, isLastYear })
    expect(at(MachineState.Selling, 3)).toBe('this year')
    expect(at(MachineState.Selling, 3, true)).toBeUndefined()
    expect(at(MachineState.PlayingCards, 3)).toBe('next year')
    expect(at(MachineState.PlayingCards, 6)).toBeUndefined()
})
