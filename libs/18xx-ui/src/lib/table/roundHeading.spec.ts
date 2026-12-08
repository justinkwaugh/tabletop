import { expect, it } from 'vitest'
import { ActionSource, GameResult, type GameAction } from '@tabletop/common'
import type { EighteenXXState, OperatingSet } from '@tabletop/18xx'
import { historyStateFixture } from './history.fixture.js'
import { historyRounds } from './historyRounds.js'
import { currentRoundHeading, operatingSetUnderway, roundLabel } from './roundHeading.js'

function closedStockRound(number: number, operatingSet?: OperatingSet): EighteenXXState {
    const state = historyStateFixture()
    return {
        ...state,
        machineState: 'StartingOperatingSet',
        stockRound: { ...state.stockRound, number, completed: true },
        operatingSet
    }
}

function operatingSet(number: number, { completed }: { completed: boolean }): OperatingSet {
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

function systemAction(id: string, type: string): GameAction {
    return { id, gameId: 'history', source: ActionSource.System, type, undoPatch: [] }
}

it('heads the first stock round once it closes, before any operating set starts', () => {
    expect(roundLabel(currentRoundHeading(closedStockRound(1)))).toBe('SR 1')
})

it('heads a stock round once it closes, before its operating set replaces the last one', () => {
    const state = closedStockRound(2, operatingSet(1, { completed: true }))
    expect(roundLabel(currentRoundHeading(state))).toBe('SR 2')
})

it('heads the operating round under way with its place in the set', () => {
    const heading = currentRoundHeading(closedStockRound(2, operatingSet(2, { completed: false })))
    expect(roundLabel(heading)).toBe('OR 2.2')
    expect(heading.roundCount).toBe(2)
})

it('keeps a closed stock round’s steps before its operating set in its history section', () => {
    const state = closedStockRound(2, operatingSet(1, { completed: true }))
    const actions = [
        systemAction('complete', 'CompleteStockRound'),
        systemAction('fine', 'PayFine')
    ]
    const events = { isEvent: () => true }
    const rounds = historyRounds(actions, state, undefined, undefined, undefined, events)
    expect(rounds.map((round) => round.label)).toEqual(['SR 2'])
})

it('takes an operating set as under way from its start until the next stock round', () => {
    expect(operatingSetUnderway(closedStockRound(1))).toBe(false)
    expect(operatingSetUnderway(closedStockRound(2, operatingSet(1, { completed: true })))).toBe(
        false
    )
    expect(operatingSetUnderway(closedStockRound(2, operatingSet(2, { completed: false })))).toBe(
        true
    )
})

it('keeps the last operating set under way once the game has ended', () => {
    const ended = {
        ...closedStockRound(2, operatingSet(2, { completed: true })),
        result: GameResult.Win
    }
    expect(operatingSetUnderway(ended)).toBe(true)
})
