import type { RouteRules, TrainRunningState } from '@tabletop/18xx'
import { Autorouter, type AutoroutingResult, type SubsidyLevels } from './autorouter.js'

export type AutoroutingRequest = {
    state: TrainRunningState
    companyId: string
    timeLimitMs?: number
}
export type AutoroutingResponse =
    { result: AutoroutingResult; error?: never } | { error: string; result?: never }
/** Asks for every subsidy level of the run instead of its best. */
export type SubsidyLevelsRequest = AutoroutingRequest & { subsidyLevels: true }
export type SubsidyLevelsResponse =
    { levels: SubsidyLevels; error?: never } | { error: string; levels?: never }
export type WorkerRequest = AutoroutingRequest | SubsidyLevelsRequest
export type WorkerResponse = AutoroutingResponse | SubsidyLevelsResponse

export function serveAutorouter(rules: RouteRules, wasmUrl: string): void {
    // Loads as the worker starts, so a warmed worker answers its first request at once.
    const router = fetch(wasmUrl).then(async (response) => {
        if (!response.ok) throw new Error('The route solver could not be loaded.')
        return Autorouter.create(await response.arrayBuffer())
    })
    // A failed load is reported to each request that awaits it, not as an unhandled rejection.
    router.catch(() => {})
    globalThis.onmessage = async (event: MessageEvent<WorkerRequest>) => {
        try {
            const { state, companyId, timeLimitMs } = event.data
            const options = timeLimitMs ? { timeLimitMs } : {}
            if ('subsidyLevels' in event.data) {
                const levels = (await router).subsidyLevels(state, rules, companyId, options)
                globalThis.postMessage({ levels } satisfies SubsidyLevelsResponse)
                return
            }
            const result = (await router).solve(state, rules, companyId, options)
            globalThis.postMessage({ result } satisfies AutoroutingResponse)
        } catch (error) {
            globalThis.postMessage({
                error: error instanceof Error ? error.message : 'Route calculation failed.'
            } satisfies WorkerResponse)
        }
    }
}
