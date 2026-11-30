import { assert, assertExists } from '@tabletop/common'
import {
    RouteEvaluation,
    RunTrains,
    trainRoutesOf,
    type EighteenXXState,
    type EighteenXXTitleRules,
    type OperatingResult,
    type RevenueCenter,
    type TrainRoute
} from '@tabletop/18xx'
import { trainRouteOverlays } from '../routes/routePresentation.js'
import type { MapRoute, MapSelection } from '../maps/mapDrawing.js'
import { RouteEditor } from './routeEditor.svelte.js'
import type { DrawnRunStandard } from './titlePresentation.js'
import type { ModuleSession } from './moduleSession.js'
import type { LocalSelection } from '@tabletop/frontend-components'
import type { SubsidyLevels } from '@tabletop/18xx-autorouter'

type RoutesState = ConstructorParameters<typeof RouteEvaluation>[0] &
    Pick<EighteenXXState, 'machineState'>
export type RoutesSession<State extends RoutesState = RoutesState> = Pick<
    ModuleSession<State, Pick<EighteenXXTitleRules, 'routeRules'>>,
    | 'state'
    | 'rules'
    | 'validActionTypes'
    | 'publishing'
    | 'selectionsVisible'
    | 'interactive'
    | 'createPlayerAction'
    | 'applyAction'
>
export type RouteOverlay = MapRoute
export const RunStepTimeLimitMs = 5000
type SolvedRoutes<State> = { state: State; result: OperatingResult; exhaustive: boolean }
type SolvedLevels<State> = { state: State; levels: SubsidyLevels }
/** How a run compares in all with the best run found. */
export type AgainstBest =
    { kind: 'best'; total: number } | { kind: 'same' } | { kind: 'less' | 'more'; amount: number }

const total = (result: OperatingResult) => result.revenue + (result.subsidy ?? 0)
const sameEarnings = (a: OperatingResult, b: OperatingResult) =>
    a.revenue === b.revenue && (a.subsidy ?? 0) === (b.subsidy ?? 0)

export class RoutesModule<State extends RoutesState> implements LocalSelection {
    #solved: SolvedRoutes<State> | undefined = $state.raw()
    #levels: SolvedLevels<State> | undefined = $state.raw()
    constructor(
        private readonly session: RoutesSession<State>,
        private readonly networkRoutes: () => readonly RouteOverlay[],
        private readonly mayDrawRoutes: (companyId: string) => boolean = () => false,
        private readonly drawnRunsEarnMost: () => DrawnRunStandard | undefined = () => undefined
    ) {}

    editor = $derived.by(() => new RouteEditor(this.session.state, this.session.rules.routeRules))
    canRun = $derived.by(
        () => this.session.interactive && this.session.validActionTypes.includes('RunTrains')
    )
    editorVisible = $derived.by(
        () => this.session.selectionsVisible && this.session.validActionTypes.includes('RunTrains')
    )
    solved = $derived.by((): SolvedRoutes<State> | undefined => {
        if (!this.editorVisible) return undefined
        const state = this.session.state
        const companyId = state.routeStep?.companyId
        if (
            companyId &&
            !new RouteEvaluation(state, this.session.rules.routeRules).runnableTrains(companyId)
                .length
        ) {
            const checked = this.evaluate(state, companyId, [])
            assertExists(checked.result, checked.reason ?? 'Invalid empty train run')
            return { state, result: checked.result, exhaustive: true }
        }
        return this.#solved?.state === state ? this.#solved : undefined
    })
    private titleDraws = $derived.by(() => {
        const companyId = this.session.state.routeStep?.companyId
        return !!companyId && this.mayDrawRoutes(companyId)
    })
    proven = $derived.by(() => this.solved?.exhaustive ?? false)
    editable = $derived.by(() => this.canRun && !!this.solved && (this.titleDraws || !this.proven))
    private drawnRunStandard = $derived.by((): DrawnRunStandard | undefined =>
        this.titleDraws ? this.drawnRunsEarnMost() : 'always'
    )
    shown = $derived.by(() => (this.editor.draft ? this.editor.result : this.solved?.result))
    drawnReason = $derived.by(() => this.editor.evaluated?.reason)
    /**
     * Whether the run may be any of its subsidy levels: the title lets this director run for less
     * than the most. A receiver's run that could not be proved may be drawn, but not for less.
     */
    offersLevels = $derived.by(() => this.editable && this.titleDraws)
    /** The run's subsidy levels where they are offered and there is more than one. */
    levels = $derived.by((): SubsidyLevels | undefined => {
        const found = this.#levels
        if (!this.offersLevels || found?.state !== this.session.state) return undefined
        return found.levels.levels.length > 1 ? found.levels : undefined
    })
    /** Whether the run's subsidy levels were found for this position, however many there are. */
    levelsFound = $derived.by(() => this.#levels?.state === this.session.state)
    /** The level the shown run is, by what it earns and pays, if it is one. */
    shownLevel = $derived.by(() => {
        const shown = this.shown
        const index = shown
            ? (this.levels?.levels.findIndex(({ result }) => sameEarnings(result, shown)) ?? -1)
            : -1
        return index < 0 ? undefined : index
    })
    /** The best run found, which a drawn run is held to where the title holds it so. */
    private standard = $derived.by(() =>
        this.editable && this.drawnRunStandard ? this.solved?.result : undefined
    )
    /** The revenue a drawn run has to reach, where the title holds drawn runs to the best found. */
    revenueToReach = $derived.by(() => this.standard?.revenue)
    /**
     * How a legal drawn run that earns less than the best found stands: refused, or allowed for
     * the higher subsidy it pays the treasury. ``subsidyToBeat`` is set where a subsidy counts.
     */
    reducedRun = $derived.by(() => {
        const drawn = this.editor.evaluated?.result
        const best = this.standard
        if (!drawn || !best || drawn.revenue >= best.revenue) return undefined
        const subsidyCounts = this.drawnRunStandard === 'unless-subsidy-rises'
        const subsidy = drawn.subsidy ?? 0
        const subsidyToBeat = best.subsidy ?? 0
        return {
            revenue: drawn.revenue,
            subsidy,
            allowed: subsidyCounts && subsidy > subsidyToBeat,
            ...(subsidyCounts && (subsidy || subsidyToBeat) ? { subsidyToBeat } : {})
        }
    })
    submission = $derived.by((): TrainRoute[] | undefined => {
        if (!this.canRun) return undefined
        if (this.editor.draft)
            return this.editor.evaluated?.result && this.reducedRun?.allowed !== false
                ? this.editor.routes
                : undefined
        return this.solved && trainRoutesOf(this.solved.result)
    })
    overlays = $derived.by((): RouteOverlay[] => {
        if (this.session.publishing) return []
        const trainIds = this.editor.trains.map((train) => train.id)
        if (!this.editorVisible) return this.recordedRunOverlays(trainIds)
        const draft = this.editor.draft
        if (!draft) return trainRouteOverlays(this.solved?.result.routes ?? [], trainIds)
        const results = this.editor.result?.routes ?? []
        return draft.routes.map((route) => ({
            ...trainRouteOverlays(
                [
                    {
                        ...route,
                        paths: [...route.paths],
                        bonuses: results.find((result) => result.trainId === route.trainId)?.bonuses
                    }
                ],
                trainIds
            )[0],
            ...(route.paths.length ? {} : { start: route.start }),
            ...(route.trainId === draft.trainId ? { chosen: true as const } : {})
        }))
    })
    /** The run already made; a train bought since can rust trains that ran it. */
    private recordedRunOverlays(trainIds: readonly string[]): RouteOverlay[] {
        const routes = this.session.state.routeStep?.result?.routes ?? []
        const allTrainsStillRunnable = routes.every((route) => trainIds.includes(route.trainId))
        return trainRouteOverlays(routes, allTrainsStillRunnable ? trainIds : undefined)
    }
    displayed = $derived.by(() =>
        this.solved || this.session.state.routeStep?.result || this.overlays.length
            ? this.overlays
            : this.networkRoutes()
    )

    setSolved(state: State, result: OperatingResult, exhaustive: boolean) {
        if (state !== this.session.state || !this.canRun) return
        const companyId = state.routeStep?.companyId
        assert(
            companyId && result.companyId === companyId,
            'Automatic routes require the operating company'
        )
        const checked = this.evaluate(state, companyId, trainRoutesOf(result))
        assertExists(checked.result, checked.reason ?? 'Invalid automatic routes')
        this.#solved = { state, result: checked.result, exhaustive }
    }
    setLevels(state: State, { levels, complete }: SubsidyLevels) {
        if (state !== this.session.state || !this.canRun) return
        const companyId = state.routeStep?.companyId
        assert(companyId, 'Subsidy levels require the operating company')
        const checked = levels.map(({ result, exhaustive }) => {
            const evaluated = this.evaluate(state, companyId, trainRoutesOf(result))
            assertExists(evaluated.result, evaluated.reason ?? 'Invalid subsidy level')
            return { result: evaluated.result, exhaustive }
        })
        this.#levels = { state, levels: { levels: checked, complete } }
    }
    /** How the run compares in all with the best run found. */
    againstBest(result: OperatingResult): AgainstBest {
        const best = this.solved?.result
        assert(best, 'There is no best run to compare with')
        if (sameEarnings(result, best)) return { kind: 'best', total: total(best) }
        const less = total(best) - total(result)
        if (less > 0) return { kind: 'less', amount: less }
        return less < 0 ? { kind: 'more', amount: -less } : { kind: 'same' }
    }
    /** Draws the level's run, or drops the drawing where the level is the best run found. */
    useLevel(index: number) {
        const level = this.levels?.levels[index]
        const best = this.solved?.result
        assert(this.offersLevels && level && best, 'Subsidy levels cannot be chosen')
        if (sameEarnings(level.result, best)) this.useBestRun()
        else this.editor.useRun(trainRoutesOf(level.result))
    }
    selectTrain(trainId: string) {
        const solved = this.solved
        assert(this.editable && solved, 'Routes cannot be drawn')
        this.editor.selectTrain(trainId, trainRoutesOf(solved.result))
    }
    tap(selection: MapSelection): boolean {
        return this.editable && this.editor.tap(selection)
    }
    async run() {
        const companyId = this.session.state.routeStep?.companyId
        const routes = this.submission
        assert(companyId && routes, 'There is no legal run to submit')
        await this.session.applyAction(
            this.session.createPlayerAction(RunTrains, { companyId, routes })
        )
    }

    clearTrain() {
        assert(this.editable, 'Routes cannot be drawn')
        this.editor.clearTrain()
    }
    attach(attachmentId: string) {
        assert(this.editable, 'Routes cannot be drawn')
        this.editor.attach(attachmentId)
    }
    togglePass(stop: RevenueCenter) {
        assert(this.editable, 'Routes cannot be drawn')
        this.editor.togglePass(stop)
    }
    /** Drops the drawn routes, so the best run found runs again. */
    useBestRun() {
        this.editor.clear()
    }
    hasManual() {
        return this.editor.hasManual()
    }
    undo() {
        return this.editor.undo()
    }
    clear() {
        this.#solved = undefined
        this.#levels = undefined
        this.editor.clear()
    }

    private evaluate(state: State, companyId: string, routes: TrainRoute[]) {
        return new RouteEvaluation(state, this.session.rules.routeRules).evaluate(companyId, routes)
    }
}
