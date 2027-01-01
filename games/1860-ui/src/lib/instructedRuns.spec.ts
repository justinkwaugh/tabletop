import { readFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { Definition, RouteRules1860, leasedTrain } from '@tabletop/1860'
import { RouteEvaluation, atRunningStep, isSolvedRun } from '@tabletop/18xx'
import {
    Autorouter,
    type AutoroutingRequest,
    type AutoroutingResponse
} from '@tabletop/18xx-autorouter'
import { InstructedRunSolver } from '@tabletop/18xx-ui'
import { assert } from '@tabletop/common'

const autorouter = await Autorouter.create(
    new Uint8Array(
        await readFile(
            createRequire(import.meta.url).resolve('@tabletop/18xx-autorouter/solver.wasm')
        )
    ).buffer
)

/** Answers as the route worker does, without a thread of its own. */
class InProcessRouteWorker extends EventTarget {
    postMessage({ state, companyId, timeLimitMs }: AutoroutingRequest) {
        const data: AutoroutingResponse = {
            result: autorouter.solve(state, RouteRules1860, companyId, { timeLimitMs })
        }
        this.dispatchEvent(new MessageEvent('message', { data }))
    }
    terminate() {}
}

describe('instructed runs', () => {
    it('runs the train an insolvent company leases', async () => {
        const scenario = JSON.parse(
            readFileSync(new URL('../scenarios/insolvent-lease.json', import.meta.url), 'utf8')
        )
        const state = Definition.runtime.hydrator.hydrateState(scenario.state)
        const solver = new InstructedRunSolver(
            () => new InProcessRouteWorker(),
            Definition.runtime,
            RouteRules1860,
            (raw) => Definition.runtime.hydrator.hydrateState(structuredClone(raw))
        )

        const run = await solver.solveNow(state, 'IOW')

        assert(isSolvedRun(run), 'The run is solved')
        expect(run.routes.map((route) => route.trainId)).toEqual([leasedTrain(state, 'IOW')?.id])
        const { result } = new RouteEvaluation(
            atRunningStep(state, 'IOW'),
            RouteRules1860
        ).evaluate('IOW', run.routes)
        expect(result?.revenue).toBeGreaterThan(0)
    })
})
