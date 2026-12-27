import {
    FinishStations,
    FinishTrack,
    isRunTrains,
    RouteEvaluation,
    titleComponents,
    trainRoutesOf,
    type EighteenXXRuntimeSchema,
    type EighteenXXState,
    type HydratedEighteenXXState,
    type RunTrains,
    type TitleStateSchema,
    type TrainRoute
} from '@tabletop/18xx'
import { routeProblemKey, type AutoroutingRequest } from '@tabletop/18xx-autorouter'
import { ActionSource, createAction, type GameAction } from '@tabletop/common'
import type { ReplayPlan, ReplayStepResolution, UndoneAction } from '@tabletop/frontend-components'
import { SvelteMap } from 'svelte/reactivity'
import type { RouteSolution } from '../routes/latestRouteSolver.js'
import type { EighteenXXSessionRules } from './eighteenXXSession.svelte.js'

const ReplayRunTimeLimitMs = 1000
const RememberedReplayRuns = 64

type CachedReplayRun = { routes: TrainRoute[] } | { failed: true }

export type ReplayRunRequest = AutoroutingRequest & { key: string }

export type ReplayRuns = Pick<ReplayModule, 'runRequest' | 'setSolved' | 'setFailed'>

export class ReplayModule<
    Schema extends TitleStateSchema = EighteenXXRuntimeSchema,
    State extends HydratedEighteenXXState<Schema> & HydratedEighteenXXState =
        HydratedEighteenXXState<Schema> & HydratedEighteenXXState
> {
    private readonly runs = new SvelteMap<string, CachedReplayRun>()

    constructor(
        private readonly getRules: () => EighteenXXSessionRules<Schema, State>,
        private readonly hasRouteWorker: () => boolean,
        private readonly manualRoutes: (
            state: EighteenXXState<Schema>,
            companyId: string
        ) => boolean,
        private readonly resolving: () => ReplayPlan<EighteenXXState<Schema>>['resolving']
    ) {}

    resolveBridge({
        state,
        entry,
        playerId
    }: {
        state: EighteenXXState<Schema>
        entry: UndoneAction
        playerId: string
    }): GameAction | undefined {
        const targetCompanyId =
            'companyId' in entry.action && typeof entry.action.companyId === 'string'
                ? entry.action.companyId
                : undefined
        if (
            !targetCompanyId ||
            (state.machineState !== 'LayingTrack' && state.machineState !== 'PlacingStation')
        ) {
            return undefined
        }
        const hydrated = this.hydrate(state)
        if (
            hydrated.machineState === 'LayingTrack' &&
            hydrated.trackStep?.companyId === targetCompanyId
        ) {
            return createAction(FinishTrack, {
                id: 'replay-bridge',
                gameId: state.gameId,
                playerId,
                source: ActionSource.User,
                companyId: targetCompanyId
            })
        }
        if (
            hydrated.machineState === 'PlacingStation' &&
            hydrated.stationStep?.companyId === targetCompanyId
        ) {
            return createAction(FinishStations, {
                id: 'replay-bridge',
                gameId: state.gameId,
                playerId,
                source: ActionSource.User,
                companyId: targetCompanyId
            })
        }
        return undefined
    }

    resolveStep({
        state,
        entry
    }: {
        state: EighteenXXState<Schema>
        entry: UndoneAction
    }): ReplayStepResolution | undefined {
        if (!this.hasRouteWorker() || !isRunTrains(entry.action)) return undefined
        const companyId = entry.action.companyId
        if (this.manualRoutes(state, companyId)) return undefined
        const hydrated = this.hydrate(state)
        if (hydrated.routeStep?.companyId !== companyId || hydrated.routeStep.result) {
            return undefined
        }
        if (
            !new RouteEvaluation(hydrated, this.getRules().routeRules).runnableTrains(companyId)
                .length
        ) {
            const action: RunTrains = { ...entry.action, routes: [] }
            return { kind: 'use', action, adapted: entry.action.routes.length > 0 }
        }
        const key = routeProblemKey(hydrated, this.getRules().routeRules, companyId)
        const cached = this.runs.get(key)
        if (!cached) return { kind: 'resolving' }
        if ('failed' in cached) return { kind: 'blocked' }
        const action: RunTrains = { ...entry.action, routes: structuredClone(cached.routes) }
        return {
            kind: 'use',
            action,
            adapted: !this.sameTrainRoutes(entry.action.routes, cached.routes)
        }
    }

    runRequest = $derived.by((): ReplayRunRequest | undefined => {
        const resolving = this.resolving()
        if (!resolving || !isRunTrains(resolving.entry.action)) return undefined
        const companyId = resolving.entry.action.companyId
        const hydrated = this.hydrate(resolving.state)
        const key = routeProblemKey(hydrated, this.getRules().routeRules, companyId)
        return {
            state: hydrated.dehydrate(),
            companyId,
            key,
            timeLimitMs: ReplayRunTimeLimitMs
        }
    })

    setSolved(key: string, solution: RouteSolution) {
        this.remember(
            key,
            solution.exhaustive ? { routes: trainRoutesOf(solution.result) } : { failed: true }
        )
    }

    setFailed(key: string) {
        this.remember(key, { failed: true })
    }

    private hydrate(state: EighteenXXState<Schema>): HydratedEighteenXXState {
        return this.getRules().state.hydrate(state, titleComponents(this.getRules()))
    }

    private remember(key: string, value: CachedReplayRun) {
        this.runs.delete(key)
        this.runs.set(key, value)
        const oldest = this.runs.keys().next()
        if (this.runs.size > RememberedReplayRuns && !oldest.done) {
            this.runs.delete(oldest.value)
        }
    }

    private sameTrainRoutes(a: readonly TrainRoute[], b: readonly TrainRoute[]): boolean {
        return JSON.stringify(a) === JSON.stringify(b)
    }
}
