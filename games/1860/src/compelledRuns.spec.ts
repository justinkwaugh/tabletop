import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { assertExists, latestPlayerUndoTarget } from '@tabletop/common'
import {
    atRunningStep,
    inReceivership,
    trainRoutesOf,
    type InstructedRunAttachment,
    type StandingRunInstruction
} from '@tabletop/18xx'
import { Autorouter } from '@tabletop/18xx-autorouter'
import { MarketPoolId } from './names.js'
import { RouteRules1860 } from './routes.js'
import type { State1860 } from './state.js'
import { kit } from '../test/kit.js'
import { Seats } from '../test/positions.js'

const autorouter = await Autorouter.create(
    new Uint8Array(
        await readFile(
            createRequire(import.meta.url).resolve('@tabletop/18xx-autorouter/solver.wasm')
        )
    ).buffer
)

function bestRoutes(state: State1860, companyId: string) {
    const solved = autorouter.solve(atRunningStep(state, companyId), RouteRules1860, companyId)
    expect(solved.exhaustive).toBe(true)
    return trainRoutesOf(solved.result)
}

function bestRun(state: State1860, companyId: string): InstructedRunAttachment {
    return { companyId, runs: [{ routes: bestRoutes(state, companyId), key: 'best' }] }
}

/** The IOW's turn at its run, with the IWNJ next to operate: p3 directs the one, p1 the other. */
function iowRunning(prepare: (state: State1860) => void = () => {}) {
    const { state } = JSON.parse(
        readFileSync(
            new URL('../../1860-ui/src/scenarios/insolvent-lease.json', import.meta.url),
            'utf8'
        )
    )
    const game = kit.table(Seats.length, 7)
    state.gameId = game.state.gameId
    prepare(state)
    game.state = state
    return game
}

/** The company's director's certificate sold to the bank pool. */
function putInReceivership(state: State1860, companyId: string): void {
    state.certificates = state.certificates.map((certificate) =>
        certificate.kind === 'share' && certificate.companyId === companyId && certificate.president
            ? { ...certificate, owner: { kind: 'bank' }, poolId: MarketPoolId }
            : certificate
    )
    expect(inReceivership(state, companyId)).toBe(true)
}

/** An instruction p1 has standing for the IWNJ. */
function instructIwnj(state: State1860): void {
    const routes = bestRoutes(state, 'IWNJ')
    const standing: StandingRunInstruction = {
        companyId: 'IWNJ',
        playerId: 'p1',
        payout: 'pay',
        declaredTrainIds: routes.map((route) => route.trainId),
        declaredRevenue: 0,
        runs: [{ routes, key: 'best' }]
    }
    state.runInstructions = [standing]
}

function nationalise(state: State1860): void {
    state.southernStockRound = true
    state.nationalisation = { closedCompanyIds: [], dividends: {} }
}

/** The IOW runs and ends its turn, the Action that ends it bringing the given runs. */
function finishIow(
    game: ReturnType<typeof iowRunning>,
    instructedRuns?: InstructedRunAttachment[]
) {
    const brought = instructedRuns ? { instructedRuns } : {}
    const run = { companyId: 'IOW', routes: bestRoutes(game.state, 'IOW') }
    // A nationalised company buys no train, so its run ends its turn.
    if (game.state.nationalisation) {
        game.act('RunTrains', { ...run, ...brought })
        return
    }
    game.act('RunTrains', run)
    game.act('FinishOperatingTurn', { companyId: 'IOW', ...brought })
}

const playedFor = (game: ReturnType<typeof iowRunning>, companyId: string) =>
    game.actions.flatMap((action) =>
        'companyId' in action && action.companyId === companyId
            ? [`${action.source}:${action.type}`]
            : []
    )

describe('runs nobody decides', () => {
    it('plays the whole turn of a company in receivership when its run comes with an Action', () => {
        const game = iowRunning((state) => putInReceivership(state, 'IWNJ'))
        finishIow(game, [bestRun(game.state, 'IWNJ')])
        expect(playedFor(game, 'IWNJ')).toEqual([
            'system:StartOperatingTurn',
            'system:FinishTrack',
            'system:FinishStations',
            'system:RunTrains',
            'system:DistributeEarnings',
            'system:FinishOperatingTurn'
        ])
    })

    it('leaves the run to the receiver when the one that came is not legal', () => {
        const game = iowRunning((state) => putInReceivership(state, 'IWNJ'))
        const routes = bestRoutes(game.state, 'IOW')
        finishIow(game, [{ companyId: 'IWNJ', runs: [{ routes, key: 'another company’s' }] }])
        expect(game.valid()).toContain('RunTrains')
    })

    it.each([
        ['no run came', () => undefined],
        ['its run could not be proved', () => [{ unsolved: true, key: 'late' }] as const]
    ])('leaves the run to the receiver when %s', (_why, runs) => {
        const game = iowRunning((state) => putInReceivership(state, 'IWNJ'))
        const brought = runs()
        finishIow(game, brought && [{ companyId: 'IWNJ', runs: [...brought] }])
        expect(game.state.machineState).toBe('RunningTrains')
        expect(game.state.routeStep?.companyId).toBe('IWNJ')
        expect(game.valid()).toContain('RunTrains')
        game.act('RunTrains', { companyId: 'IWNJ', routes: bestRoutes(game.state, 'IWNJ') })
        expect(game.state.routeStep?.companyId).not.toBe('IWNJ')
        expect(game.state.compelledRuns).toBeUndefined()
    })

    it('leaves a directed company its own run before British Rail forms', () => {
        const game = iowRunning()
        finishIow(game, [bestRun(game.state, 'IWNJ')])
        expect(playedFor(game, 'IWNJ')).not.toContain('system:RunTrains')
        expect(game.player).toBe('p1')
    })

    it('runs every company once British Rail has formed, crediting its director', () => {
        const game = iowRunning(nationalise)
        finishIow(game, [bestRun(game.state, 'IWNJ')])
        const run = game.actions.find(
            (action) => action.type === 'RunTrains' && action.source === 'system'
        )
        expect(run).toMatchObject({ companyId: 'IWNJ', playerId: 'p1' })
    })

    it('takes an Action bringing a run for a company that does not operate yet', () => {
        const game = iowRunning(nationalise)
        expect(game.state.operatingSet?.companyOrder).not.toContain('VYSC')
        const unused = { companyId: 'VYSC', runs: [{ routes: [], key: 'floats later' }] }
        finishIow(game, [bestRun(game.state, 'IWNJ'), unused])
        expect(playedFor(game, 'IWNJ')).toContain('system:RunTrains')
    })

    it('ends the instruction of a director who has lost the company before it runs', () => {
        const game = iowRunning((state) => {
            instructIwnj(state)
            putInReceivership(state, 'IWNJ')
        })
        finishIow(game, [bestRun(game.state, 'IWNJ')])
        expect(playedFor(game, 'IWNJ')).toContain('system:RunTrains')
        expect(game.state.runInstructions).toBeUndefined()
    })

    it('leaves the run to the director who undoes the turn an instruction played', () => {
        const game = iowRunning((state) => {
            nationalise(state)
            instructIwnj(state)
        })
        finishIow(game, [bestRun(game.state, 'IWNJ')])
        const target = latestPlayerUndoTarget(game.actions, 'p1')
        assertExists(target, 'p1 may undo the turn the IWNJ played')
        let undone = game.state
        for (const action of game.actions.slice(game.actions.indexOf(target)).toReversed())
            undone = game.engine.undoProcessedAction({ state: undone, action })
        const [stop] = game.engine.actionsAfterUndo({
            undone: target,
            state: undone,
            game: game.game,
            reapplied: []
        })

        const { updatedState } = game.engine.executeCanonicalAction({
            game: game.game,
            state: undone,
            action: stop
        })

        expect(updatedState.machineState).toBe('RunningTrains')
        expect(updatedState.routeStep?.companyId).toBe('IWNJ')
        expect(updatedState.activePlayerIds).toEqual(['p1'])
    })
})
