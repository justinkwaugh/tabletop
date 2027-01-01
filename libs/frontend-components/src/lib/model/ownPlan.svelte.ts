import * as Value from 'typebox/value'
import { toast } from 'svelte-sonner'
import {
    ActionSource,
    MAX_PLANNED_STEPS,
    MAX_PLAN_LENGTH,
    PlanStanding,
    PlanningRole,
    actionTiming,
    asPlanned,
    assert,
    calculateActionChecksum,
    createPatch,
    createPlanningAction,
    foreseePlan,
    isAskedFirst,
    nextPlanMove,
    unplayedSteps,
    type ActionTiming,
    type GameAction,
    type GamePlanning,
    type GameState,
    type HydratedGameState,
    type PlanContext,
    type PlanForesight,
    type PlayerPlan,
    type Visibility
} from '@tabletop/common'
import type { RemoteApiService } from '../services/remoteApiService.js'
import type { GameContext } from './gameContext.svelte.js'
import { HostedPlan, type PlanChange, type ProposedPlanChange } from './hostedPlan.svelte.js'
import type { TransitionKind, VisibleStep } from './transitionPresenter.js'

export type PlannedStep<T extends GameState = GameState> = {
    readonly action: GameAction
    readonly position: T
    /** `played` in the position on screen, `failed` there, or `behind` the one that failed. */
    readonly status: 'played' | 'failed' | 'behind'
    /** Its place in the order in which the steps were planned. */
    readonly rank: number
}

export type PlanView<T extends GameState> = {
    readonly recorded: T
    readonly history: readonly GameAction[]
    readonly steps: readonly PlannedStep<T>[]
}

export type OwnPlanSession = {
    api: Pick<RemoteApiService, 'editPlan' | 'playPlan'>
    planner(): { playerId: string; perspective?: Visibility.Perspective } | undefined
    /** Whether nothing else is under way that the host would have to wait for. */
    isIdle(): boolean
    isDisposed(): boolean
    present(kind: TransitionKind, change?: () => void): void
}

export type PlanSubmission = {
    readonly action: GameAction
    readonly plan?: readonly GameAction[]
}

export type PlanRevision = Extract<TransitionKind, 'own-action' | 'other-action'>

/** An Undo that shows in the plan already. `stepIds` leave it with the Undo. */
export type PlanUndo = {
    readonly stepIds: readonly string[]
    landed(): void
    failed(): void
}

type TakenStep = {
    readonly step: GameAction
    /** What it stood in front of in the plan, if that was planned earlier. */
    readonly before?: string
}

type Outlook<T extends GameState> = {
    readonly recorded: T
    readonly history: readonly GameAction[]
    readonly playerId?: string
    readonly steps: readonly GameAction[]
    /** The same in the order they were planned, as far as this screen has seen it. */
    readonly byAge: readonly GameAction[]
    /** Whether there is a plan. Without one there can still be something to foresee. */
    readonly stands: boolean
    readonly foresight?: PlanForesight<T>
}

/**
 * A Player's own turn as if all they planned had been played, over a game that others play on in.
 * It is worked out anew whenever the game or the plan changes.
 */
export class OwnPlan<T extends GameState, U extends HydratedGameState<T> & T> {
    context?: GameContext<T, U> = $state.raw()
    /** What the Player took back, in the order it would come again. It keeps its id when it does. */
    private undone = $state.raw<readonly TakenStep[]>([])
    private submittedId?: string
    private readonly hosted: HostedPlan
    private outlook: Outlook<T>
    private askedFor?: Outlook<T>
    private isAsking = false

    constructor(
        private readonly recorded: GameContext<T, U>,
        private readonly planning: GamePlanning<T>,
        private readonly session: OwnPlanSession,
        plan: PlayerPlan | undefined
    ) {
        this.hosted = new HostedPlan(
            {
                edit: (edit) => this.session.api.editPlan(this.recorded.game, edit),
                isDisposed: () => this.session.isDisposed(),
                onAnswer: () => {
                    this.forgetRedone()
                    this.session.present('other-action')
                    this.playIfDue()
                }
            },
            plan
        )
        this.outlook = this.lookOut([])
        this.show()
    }

    /** Whether what is on screen is only what the others leave, with nothing planned. */
    get isPreview(): boolean {
        return this.context !== undefined && !this.outlook.stands
    }

    get redoable(): GameAction | undefined {
        return this.nextUndone?.step
    }

    private get nextUndone(): TakenStep | undefined {
        return this.undone.find(({ step }) => !this.isBack(step))
    }

    accept(plan: PlayerPlan | undefined) {
        this.hosted.accept(plan)
    }

    timingOf(action: GameAction): ActionTiming | undefined {
        const context = this.planContext()
        if (context === undefined || context.playerId !== action.playerId) return undefined
        const working = this.outlook.foresight?.outcomes.map(({ step }) => step) ?? []
        return actionTiming(context, working, action)
    }

    /** Undefined when the Action has joined the plan that stands, or has to wait for it. */
    submissionFor(action: GameAction): PlanSubmission | undefined {
        const timing = this.timingOf(action)
        if (timing === 'planned' && !this.hasRoomFor(action)) {
            toast.info('Your plan is full. Choose Done, or undo something first.')
            return undefined
        }
        if (!this.undone.some(({ step }) => step.id === action.id)) this.undone = []
        const { stands } = this.outlook
        if (timing === 'planned') {
            const step = asPlanned($state.snapshot(action))
            const context = this.planContext()
            if (!stands && context) {
                return { action: createPlanningAction(context, PlanningRole.Starts), plan: [step] }
            }
            this.addBeforeFailure(step)
            return undefined
        }
        if (typeof timing === 'object' && stands) {
            toast.info('That has to wait until your plan has been played')
            return undefined
        }
        return { action }
    }

    /** Shows a plan at once that its first Action has yet to bring to the host. */
    starting(steps: readonly GameAction[]): ProposedPlanChange {
        return this.hosted.propose(() => steps)
    }

    /**
     * Changes the plan as a whole: as a move of the Player's own, or where it stands, which leaves
     * alone what they have chosen but not played.
     */
    revise(kind: PlanRevision, change: PlanChange) {
        this.undone = []
        this.change(kind, (steps) => change(steps).map(asPlanned))
    }

    drop(actionIds: readonly string[]) {
        this.undone = []
        this.change('undo', (steps) => steps.filter(({ id }) => !actionIds.includes(id)))
    }

    /**
     * What taking an Action back undoes of the recorded game, if anything. With nothing to keep, a
     * plan that comes to nothing goes with the Action that started it, as long as `mayUndo` allows.
     */
    recordedTarget(
        target: GameAction,
        kept: readonly GameAction[] | undefined,
        mayUndo: (start: GameAction) => boolean
    ): GameAction | undefined {
        const { steps } = this.outlook
        const isEmptied = !kept?.length && this.stepsFrom(target, kept).length === steps.length
        const start = isEmptied ? this.startBefore(target) : undefined
        if (start !== undefined && mayUndo(start)) return start
        return steps.some(({ id }) => id === target.id) ? undefined : target
    }

    takeBack(target: GameAction, kept?: readonly GameAction[]): void {
        const taken = this.stepsFrom(target, kept)
        this.undone = this.undoneWith(taken)
        this.change('undo', this.leavingOut(taken))
    }

    takingBack(target: GameAction, kept?: readonly GameAction[]): PlanUndo {
        const taken = this.stepsFrom(target, kept)
        this.undone = this.undoneWith(taken)
        const proposed = taken.length > 0 ? this.hosted.propose(this.leavingOut(taken)) : undefined
        return {
            stepIds: taken.map(({ id }) => id),
            // The host changes the plan with the Undo, unless it is from before it could.
            landed: () => proposed?.confirmIfMissing(),
            failed: () => {
                this.hosted.doubt()
                proposed?.withdraw()
            }
        }
    }

    // Without `kept` what was planned since the target, and otherwise what stands behind it.
    private stepsFrom(
        target: GameAction,
        kept: readonly GameAction[] | undefined
    ): readonly GameAction[] {
        const { steps, byAge } = this.outlook
        const among = kept ? steps : byAge
        const position = among.findIndex(({ id }) => id === target.id)
        const later = position < 0 ? among : among.slice(position)
        return kept ? later.filter((step) => kept.every(({ id }) => id !== step.id)) : later
    }

    private undoneWith(taken: readonly GameAction[]): TakenStep[] {
        const isKnown = ({ id }: GameAction) => this.undone.some(({ step }) => step.id === id)
        return [...this.withPlaces(taken.filter((step) => !isKnown(step))), ...this.undone]
    }

    private withPlaces(taken: readonly GameAction[]): TakenStep[] {
        const { steps, byAge } = this.outlook
        const age = new Map(byAge.map(({ id }, index) => [id, index]))
        const isOlder = (one: GameAction, than: GameAction) =>
            (age.get(one.id) ?? 0) < (age.get(than.id) ?? 0)
        return taken.map((step) => {
            const behind = steps.slice(steps.indexOf(step) + 1)
            return { step, before: behind.find((other) => isOlder(other, step))?.id }
        })
    }

    async redo(submit: (action: GameAction) => Promise<void>): Promise<void> {
        const next = this.nextUndone
        if (next === undefined) return
        const action = { ...structuredClone(next.step), createdAt: new Date() }
        const later = this.undone.slice(this.undone.indexOf(next) + 1)
        const isAmongOthers =
            later.some(({ step }) => this.isPlanned(step)) ||
            this.outlook.steps.some(({ id }) => id === next.before)
        const timing = this.timingOf(action)
        const joinsPlan = timing === 'planned' && this.outlook.stands && this.hasRoomFor(action)
        if (
            isAmongOthers ||
            joinsPlan ||
            this.outlook.foresight?.broken ||
            this.isAskedFirst(action)
        ) {
            this.change('own-action', (steps) => this.withStepsInOrder(steps, next, later))
            return
        }
        if (typeof timing === 'object') {
            toast.info('That is not possible right now')
            return
        }
        this.submittedId = action.id
        try {
            await submit(action)
        } finally {
            this.submittedId = undefined
            this.forgetRedone()
        }
    }

    // What comes after it can be there already, as when an earlier change was lost.
    private withStepsInOrder(
        steps: readonly GameAction[],
        next: TakenStep,
        later: readonly TakenStep[]
    ): readonly GameAction[] {
        if (steps.some(({ id }) => id === next.step.id)) return steps
        const moved = later.filter(({ step }) => steps.some(({ id }) => id === step.id))
        const others = steps.filter(({ id }) => moved.every(({ step }) => step.id !== id))
        return [next, ...moved].reduce<readonly GameAction[]>(
            (placed, { step, before }) => this.withStepBefore(before, placed, step),
            others
        )
    }

    private isPlanned({ id }: GameAction): boolean {
        return this.hosted.steps.some((step) => step.id === id)
    }

    private isBack(step: GameAction): boolean {
        return this.recorded.hasAction(step.id) || this.isPlanned(step)
    }

    // One in the plan behind another still to come is remembered, for the other goes before it.
    private forgetRedone() {
        const isDone = ({ id }: GameAction) =>
            id !== this.submittedId && this.recorded.hasAction(id)
        const left = this.undone.filter(({ step }) => !isDone(step))
        const first = this.hosted.isSettled
            ? left.findIndex(({ step }) => step.id === this.submittedId || !this.isBack(step))
            : 0
        const undone = first < 0 ? [] : left.slice(first)
        if (undone.length !== this.undone.length) this.undone = undone
    }

    private isAskedFirst(action: GameAction): boolean {
        const playerId = this.session.planner()?.playerId
        if (playerId === undefined) return false
        return isAskedFirst(this.planning, this.recorded.state, playerId, action)
    }

    /**
     * Has the host play what it would otherwise play a while later. A failure keeps its time, for
     * whoever caused it can still take that back.
     */
    playIfDue(): void {
        const { outlook } = this
        if (this.askedFor === outlook || this.isAsking || this.hosted.isChanging) return
        if (!this.session.isIdle() || !this.canGoOn()) return
        this.askedFor = outlook
        this.isAsking = true
        this.session.api
            .playPlan(this.recorded.game)
            .catch((error) => console.error('Unable to have the plan played:', error))
            .finally(() => {
                this.isAsking = false
                this.playIfDue()
            })
    }

    private canGoOn(): boolean {
        const context = this.planContext()
        const move = context && nextPlanMove(context, this.outlook.steps)
        if (move === undefined) return false
        return this.planning.planningRole(move.action) !== PlanningRole.Fails
    }

    private hasRoomFor(action: GameAction): boolean {
        const most = this.planning.finishes(action) ? MAX_PLAN_LENGTH : MAX_PLANNED_STEPS
        return this.outlook.steps.length < most
    }

    // What the Player does instead of a planned Action that failed takes its place in the plan.
    private addBeforeFailure(step: GameAction) {
        const broken = this.outlook.foresight?.broken
        this.change('own-action', (steps) => this.withStepBefore(broken?.id, steps, step))
    }

    private withStepBefore(
        nextId: string | undefined,
        steps: readonly GameAction[],
        step: GameAction
    ): readonly GameAction[] {
        if (steps.some(({ id }) => id === step.id)) return steps
        const position = steps.findIndex(({ id }) => id === nextId)
        return position < 0 ? [...steps, step] : steps.toSpliced(position, 0, step)
    }

    private change(kind: PlanRevision | 'undo', change: PlanChange) {
        const playerId = this.session.planner()?.playerId
        if (playerId === undefined) return
        this.session.present(kind, () =>
            this.hosted.propose((steps) => change(this.unplayed(steps, playerId))).confirm()
        )
    }

    /** The Action that started the plan, if the Player has played nothing between it and `target`. */
    private startBefore(target: GameAction): GameAction | undefined {
        const { actions } = this.recorded
        const own = actions.filter(
            ({ source, playerId }) => source === ActionSource.User && playerId === target.playerId
        )
        const position = own.findIndex(({ id }) => id === target.id)
        const previous = (position < 0 ? own : own.slice(0, position)).findLast((action) => {
            const role = this.planning.planningRole(action)
            return role === undefined || role === PlanningRole.Starts
        })
        return previous && this.planning.planningRole(previous) ? previous : undefined
    }

    private unplayed(steps: readonly GameAction[], playerId: string): readonly GameAction[] {
        const left = steps.filter(({ id }) => !this.recorded.hasAction(id))
        return unplayedSteps(this.planning, this.recorded.state, playerId, left)
    }

    /**
     * Takes in what changed in the game and in the plan. Returns what there is to show of it, or
     * nothing where the recorded game speaks for itself.
     */
    follow(): readonly VisibleStep<T>[] | undefined {
        this.forgetRedone()
        const before = this.outlook
        const now = this.lookOut(before.byAge)
        if (this.isSameOutlook(before, now)) return undefined
        this.outlook = now
        this.show()
        if (!before.foresight && !now.foresight) return undefined
        return this.stepsBetween(before, now)
    }

    private planContext(state = this.recorded.state): PlanContext<T, U> | undefined {
        const planner = this.session.planner()
        const { engine, game } = this.recorded
        return planner && { engine, game, state, ...planner }
    }

    private lookOut(seen: readonly GameAction[]): Outlook<T> {
        const { state: recorded, actions: history } = this.recorded
        const context = this.planContext()
        if (context === undefined) {
            return { recorded, history, steps: [], byAge: [], stands: false }
        }
        const { playerId } = context
        const standing = this.planning.standing(recorded, playerId)
        const steps = standing === undefined ? [] : this.unplayed(this.hosted.steps, playerId)
        const stands = this.hasPlan(context, steps)
        const foresight = this.foresee(context, steps)
        const byAge = this.inOrderPlanned(steps, seen)
        return { recorded, history, playerId, steps, byAge, stands, foresight }
    }

    private inOrderPlanned(
        steps: readonly GameAction[],
        seen: readonly GameAction[]
    ): readonly GameAction[] {
        const known = seen.flatMap((one) => steps.find(({ id }) => id === one.id) ?? [])
        return [...known, ...steps.filter((step) => !known.includes(step))]
    }

    /** Whoever has the turn back with nothing left of their plan plays on in the game as it is. */
    private hasPlan({ state, playerId }: PlanContext<T, U>, steps: readonly GameAction[]): boolean {
        const standing = this.planning.standing(state, playerId)
        return standing === PlanStanding.Waits || (standing !== undefined && steps.length > 0)
    }

    private foresee(
        context: PlanContext<T, U>,
        steps: readonly GameAction[]
    ): PlanForesight<T> | undefined {
        if (this.hasPlan(context, steps)) return foreseePlan(context, steps)
        const start = this.planning.previewState?.(context.state, context.playerId)
        return start && { start, outcomes: [] }
    }

    private show() {
        const { foresight } = this.outlook
        if (foresight === undefined) {
            this.context = undefined
            return
        }
        const context = this.recorded.planned(
            this.shownIn(foresight),
            this.joinedActions(foresight),
            this.planView(foresight)
        )
        if (this.context) this.context.restoreFrom(context)
        else this.context = context
    }

    // The history of what is on screen, as one. The Player's position differs from the recorded
    // one from the moment they plan, so the first Action after that has to tell the difference.
    private joinedActions({ start, outcomes }: PlanForesight<T>): GameAction[] {
        const { recorded, history } = this.outlook
        const planned = outcomes.flatMap(({ processedActions }) => processedActions)
        const [first, ...rest] = planned
        if (first !== undefined) {
            const after = this.recorded.engine.applyProcessedAction({
                action: first,
                state: start,
                game: this.recorded.game
            })
            return [...history, this.actionBetween(recorded, after, first), ...rest]
        }
        const last = history.at(-1)
        if (last === undefined) return []
        const before = this.recorded.engine.undoProcessedAction({ action: last, state: recorded })
        return [...history.slice(0, -1), this.actionBetween(before, start, last)]
    }

    private actionBetween(before: T, after: T, action: GameAction): GameAction {
        return {
            ...action,
            undoPatch: createPatch(after, before),
            forwardPatch: createPatch(before, after)
        }
    }

    private planView(foresight: PlanForesight<T>): PlanView<T> {
        const { start, outcomes, broken } = foresight
        const { recorded, history, steps, byAge } = this.outlook
        const rankOf = (action: GameAction) => byAge.indexOf(action)
        const played = outcomes.map(({ step: action }, index): PlannedStep<T> => {
            const position = outcomes[index - 1]?.state ?? start
            return { action, position, status: 'played', rank: rankOf(action) }
        })
        const isPlayed = new Set(played.map(({ action }) => action.id))
        const unplayed = steps
            .filter(({ id }) => !isPlayed.has(id))
            .map((action): PlannedStep<T> => {
                const status = action.id === broken?.id ? 'failed' : 'behind'
                const position = this.shownIn(foresight)
                return { action, position, status, rank: rankOf(action) }
            })
        return { recorded, history, steps: [...played, ...unplayed] }
    }

    private stepsBetween(before: Outlook<T>, now: Outlook<T>): VisibleStep<T>[] {
        const arrived = this.arrivedSince(before)
        if (arrived === undefined) return []
        const { engine, game } = this.recorded
        const seen = new Set(
            before.foresight?.outcomes.flatMap(({ processedActions }) =>
                processedActions.map(({ id }) => id)
            )
        )
        const shown: VisibleStep<T>[] = []
        let recorded = before.recorded
        let waiting = before.steps
        for (const action of arrived) {
            recorded = engine.applyProcessedAction({ action, state: recorded, game })
            waiting = waiting.filter(({ id }) => id !== action.id)
            if (seen.has(action.id) || this.planning.planningRole(action)) continue
            const context = this.planContext(recorded)
            const foresight = context && this.foresee(context, waiting)
            shown.push({ action, state: foresight ? this.shownIn(foresight) : recorded })
        }
        let state = now.foresight?.start
        for (const { processedActions } of now.foresight?.outcomes ?? []) {
            for (const action of processedActions) {
                assert(state !== undefined, 'A planned Action follows on from a position')
                state = engine.applyProcessedAction({ action, state, game })
                if (!seen.has(action.id)) shown.push({ action, state })
            }
        }
        return shown
    }

    // Undefined when the game went back, as after an Undo.
    private arrivedSince({ recorded }: Outlook<T>): GameAction[] | undefined {
        const { actions, state } = this.recorded
        const arrived = actions.filter(({ index = -1 }) => index >= recorded.actionCount)
        return calculateActionChecksum(recorded.actionChecksum, arrived) === state.actionChecksum
            ? arrived
            : undefined
    }

    private leavingOut(taken: readonly GameAction[]): PlanChange {
        const ids = new Set(taken.map(({ id }) => id))
        return (steps) => steps.filter(({ id }) => !ids.has(id))
    }

    private shownIn({ start, outcomes }: PlanForesight<T>): T {
        return outcomes.at(-1)?.state ?? start
    }

    private isSameOutlook(one: Outlook<T>, other: Outlook<T>): boolean {
        return (
            one.recorded === other.recorded &&
            one.history === other.history &&
            one.playerId === other.playerId &&
            one.steps.length === other.steps.length &&
            one.steps.every((step, index) => Value.Equal(step, other.steps[index]))
        )
    }
}
