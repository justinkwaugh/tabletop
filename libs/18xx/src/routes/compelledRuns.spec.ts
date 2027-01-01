import { describe, expect, it } from 'vitest'
import { minimalPlayState, TestCompanyId, TestPlayerId } from '../testing/index.js'
import {
    awaitedCompelledRun,
    compelledRunsAhead,
    consumeInstructedRun,
    dropBroughtRuns,
    isCompelledRun,
    keepBroughtRuns,
    nextCompelledRun,
    type RunInstructionState,
    type StandingRunInstruction
} from './instructedRuns.js'
import type { TrainRunningState } from './route.js'
import type { OperatingState } from '../operating/operatingSet.js'

const compelled = { runCompelled: () => true }
const run = (key: string) => ({ routes: [], key })

type Position = TrainRunningState & RunInstructionState & OperatingState & { machineState: string }

/** The company's turn to run, presided over by the test player. */
function running(declared: Partial<StandingRunInstruction> | undefined = undefined): Position {
    return {
        ...minimalPlayState(),
        machineState: 'RunningTrains',
        certificates: [
            {
                id: 'president',
                kind: 'share',
                companyId: TestCompanyId,
                shares: 2,
                president: true,
                owner: { kind: 'player', playerId: TestPlayerId }
            }
        ],
        operatingSet: {
            number: 1,
            roundNumber: 1,
            roundCount: 1,
            companyOrder: ['done', TestCompanyId],
            completedCompanyIds: ['done'],
            privateIncomePaid: true,
            completed: false
        },
        routeStep: { companyId: TestCompanyId },
        compelledRuns: [{ companyId: TestCompanyId, runs: [run('first'), run('second')] }],
        ...(declared
            ? {
                  runInstructions: [
                      {
                          companyId: TestCompanyId,
                          playerId: TestPlayerId,
                          payout: 'pay',
                          declaredRevenue: 0,
                          declaredTrainIds: [],
                          runs: [run('declared')],
                          ...declared
                      }
                  ]
              }
            : {})
    }
}

describe('compelled runs', () => {
    it('makes the run an Action brought where the title compels it', () => {
        const state = running()
        const action = { companyId: TestCompanyId, routes: [] }
        expect(isCompelledRun(state, compelled, action)).toBe(true)
        expect(isCompelledRun(state, {}, action)).toBe(false)
        expect(isCompelledRun(state, { runCompelled: () => false }, action)).toBe(false)
    })

    it('waits for a run while none has come, and looks ahead only at companies yet to operate', () => {
        const state = running()
        expect(awaitedCompelledRun(state, compelled)).toBe(TestCompanyId)
        expect(compelledRunsAhead(state, compelled)).toEqual([TestCompanyId])
        expect(awaitedCompelledRun({ ...state, machineState: 'LayingTrack' }, compelled)).toBe(
            undefined
        )
    })

    it.each([
        ['stands', {}, undefined],
        ['stopped, its president to take the turn', { stopReason: 'run-lowered' }, 'first'],
        ['is a former president’s', { playerId: 'blair' }, undefined],
        [
            'stopped and is a former president’s',
            { playerId: 'blair', stopReason: 'run-lowered' },
            undefined
        ]
    ] as const)('comes after a Run Instruction that %s', (_what, declared, key) => {
        expect(nextCompelledRun(running(declared), compelled, TestCompanyId)?.key).toBe(key)
    })

    it('makes no run that could not be proved', () => {
        const state = running()
        keepBroughtRuns(state, [
            { companyId: TestCompanyId, runs: [{ unsolved: true, key: 'late' }] }
        ])
        expect(nextCompelledRun(state, compelled, TestCompanyId)).toBeUndefined()
    })

    it('spends the runs in order and keeps the last until an Action brings others', () => {
        const state = running()
        const next = () => nextCompelledRun(state, compelled, TestCompanyId)?.key
        consumeInstructedRun(state, TestCompanyId)
        expect(next()).toBe('second')
        consumeInstructedRun(state, TestCompanyId)
        expect(next()).toBe('second')
        keepBroughtRuns(state)
        expect(state).not.toHaveProperty('compelledRuns')
    })

    it('drops one company’s runs', () => {
        const state = running()
        const other = { companyId: 'other', runs: [run('other')] }
        keepBroughtRuns(state, [...(state.compelledRuns ?? []), other])
        dropBroughtRuns(state, TestCompanyId)
        expect(state.compelledRuns).toEqual([other])
    })
})
