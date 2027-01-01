import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { Definition, RouteRules1860, leasedTrain, type State1860 } from '@tabletop/1860'
import { evaluateInstructedRoutes, isSolvedRun, type TrainRoute } from '@tabletop/18xx'
import {
    Autorouter,
    type AutoroutingRequest,
    type AutoroutingResponse
} from '@tabletop/18xx-autorouter'
import { InstructedRunSolver } from '@tabletop/18xx-ui'
import {
    ActionSource,
    GameEngine,
    assert,
    assertExists,
    type Game,
    type GameAction
} from '@tabletop/common'

const autorouter = await Autorouter.create(
    new Uint8Array(
        await readFile(
            createRequire(import.meta.url).resolve('@tabletop/18xx-autorouter/solver.wasm')
        )
    ).buffer
)

class InProcessRouteWorker extends EventTarget {
    postMessage({ state, companyId, timeLimitMs }: AutoroutingRequest) {
        const data: AutoroutingResponse = {
            result: autorouter.solve(state, RouteRules1860, companyId, { timeLimitMs })
        }
        this.dispatchEvent(new MessageEvent('message', { data }))
    }
    terminate() {}
}

function scenario(name: string): { game: Game; state: State1860 } {
    return JSON.parse(readFileSync(new URL(`../scenarios/${name}.json`, import.meta.url), 'utf8'))
}

function routeSolver() {
    return new InstructedRunSolver(
        () => new InProcessRouteWorker(),
        Definition.runtime,
        RouteRules1860,
        (raw) => Definition.runtime.hydrator.hydrateState(structuredClone(raw))
    )
}

describe('instructed runs', () => {
    it('runs the train an insolvent company leases', async () => {
        const state = Definition.runtime.hydrator.hydrateState(scenario('insolvent-lease').state)

        const run = await routeSolver().solveNow(state, 'IOW')

        assert(isSolvedRun(run), 'The run is solved')
        expect(run.routes.map((route) => route.trainId)).toEqual([leasedTrain(state, 'IOW')?.id])
        const { result } = evaluateInstructedRoutes(state, RouteRules1860, 'IOW', run.routes)
        expect(result?.revenue).toBeGreaterThan(0)
    })

    it('plays the nationalisation rounds to the end of the game from one move', async () => {
        const { game, state } = scenario('nationalisation')
        const companyId = state.routeStep?.companyId
        assertExists(companyId, 'A nationalised company is running')
        const own = await routeSolver().solveNow(
            Definition.runtime.hydrator.hydrateState(state),
            companyId
        )
        assert(isSolvedRun(own), 'The run is solved')
        const move: GameAction & { companyId: string; routes: TrainRoute[] } = {
            id: 'run',
            gameId: state.gameId,
            source: ActionSource.User,
            type: 'RunTrains',
            playerId: state.activePlayerIds[0],
            companyId,
            routes: own.routes
        }

        const action = await routeSolver().withRuns(move, {
            game,
            state,
            perspective: { kind: 'spectator' }
        })

        const { processedActions, updatedState } = new GameEngine(
            Definition.runtime
        ).executeCanonicalAction({ game, state, action })
        expect(updatedState.machineState).toBe('GameOver')
        expect(
            processedActions.filter((entry) => entry.type === 'RunTrains').length
        ).toBeGreaterThan(state.operatingSet?.companyOrder.length ?? 0)
    })
})
