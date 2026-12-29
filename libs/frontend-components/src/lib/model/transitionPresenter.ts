import type {
    Game,
    GameAction,
    GameEngine,
    GameRuntime,
    GameState,
    HydratedGameState
} from '@tabletop/common'
import type { PlanView } from './ownPlan.svelte.js'
import { sameStoredState } from './storedState.js'

export type TransitionKind =
    | 'initial'
    | 'own-action'
    | 'other-action'
    | 'reconciliation'
    | 'undo'
    | 'history'
    | 'exploration'
    | 'view-switch'
    | 'edit'

export type TransitionIntent = 'actions' | 'state' | 'silent'

export type TransitionRequest = { kind: TransitionKind; intent?: TransitionIntent }

/** An Action to show on the way to a new state, and the state on screen once it has been shown. */
export type VisibleStep<T extends GameState> = {
    readonly action: GameAction
    readonly state: T
}

/**
 * Changes what is on screen. Returns the steps to show on the way where the context's own Actions
 * do not tell them, as when a plan is played over the Actions of others; none to show the change
 * at once.
 */
export type PresentedWrite<T extends GameState> = () => readonly VisibleStep<T>[] | void

/**
 * A published transition: its kind, the actions its listeners replayed, and the intent it was
 * presented with, `silent` when no listener saw it.
 */
export type PresentedTransition = {
    kind: TransitionKind
    actions: GameAction[]
    intent: TransitionIntent
}

export interface AnimationTimeline {
    play(): Promise<void>
    runAfterAnimations(): void
}

export type TransitionStep<U, A> = {
    kind: TransitionKind
    to: U
    from?: U
    action?: GameAction
    animationContext: A
}

export type TransitionListener<U, A> = (step: TransitionStep<U, A>) => Promise<void>

export interface PresentableContext<T extends GameState, U extends HydratedGameState<T> & T> {
    readonly state: T
    readonly actions: readonly GameAction[]
    readonly plan?: PlanView<T>
    readonly game: Game
    readonly engine: Pick<GameEngine<T, U>, 'applyProcessedAction'>
    readonly runtime: Pick<GameRuntime<T, U>, 'hydrator'>
}

export interface DisplayedStateOutput<T extends GameState, U> {
    /**
     * `actions` are the ones that led to `state`, and `plan` what it holds ahead of the others,
     * read from the same context at the same time.
     */
    publish(
        state: U,
        transition: PresentedTransition,
        actions: GameAction[],
        plan: PlanView<T> | undefined
    ): void
    /** What led to the state on screen is told anew. The state itself did not change. */
    publishActions(actions: GameAction[], plan: PlanView<T> | undefined): void
    setPending(pending: boolean): void
}

export interface TransitionPresenterDependencies<
    T extends GameState,
    U extends HydratedGameState<T> & T,
    A extends AnimationTimeline
> {
    source(): PresentableContext<T, U>
    output: DisplayedStateOutput<T, U>
    createAnimationContext(): A
    onError(error: unknown): void
}

// A context's state and what led to it, read at the same moment
type Observation<T extends GameState, U extends HydratedGameState<T> & T> = {
    context: PresentableContext<T, U>
    state: T
    actions: GameAction[]
    plan: PlanView<T> | undefined
}

type PendingChange<T extends GameState, U extends HydratedGameState<T> & T> = Observation<T, U> & {
    kind: TransitionKind
    intent: TransitionIntent
    steps: readonly VisibleStep<T>[] | undefined
}

const DEFAULT_INTENT: Record<TransitionKind, TransitionIntent> = {
    initial: 'actions',
    'own-action': 'actions',
    'other-action': 'actions',
    reconciliation: 'state',
    undo: 'state',
    history: 'state',
    exploration: 'state',
    'view-switch': 'silent',
    edit: 'actions'
}

const QUIETNESS: Record<TransitionIntent, number> = { silent: 0, state: 1, actions: 2 }

// Loading earlier history only adds actions before a context's loaded window, never replaces
// any, so actions read before the load are completed from the context's current list.
function withEarlierHistory<T extends GameState, U extends HydratedGameState<T> & T>(
    actions: GameAction[],
    state: GameState,
    context: PresentableContext<T, U>
): GameAction[] {
    const firstIndex = actions[0]?.index ?? state.actionCount
    const earlier = context.actions.filter(
        (action) => action.index !== undefined && action.index < firstIndex
    )
    return earlier.length === 0 ? actions : [...earlier, ...actions]
}

export class TransitionPresenter<
    T extends GameState,
    U extends HydratedGameState<T> & T,
    A extends AnimationTimeline
> {
    private readonly listeners = new Set<TransitionListener<U, A>>()
    private displayed?: U
    private displayedContext?: PresentableContext<T, U>
    private displayedActions: GameAction[] = []
    private displayedPlan?: PlanView<T>
    private incomingState?: U
    private running = false
    private pending?: PendingChange<T, U>
    private waiters: Array<() => void> = []

    constructor(private readonly deps: TransitionPresenterDependencies<T, U, A>) {}

    get incoming(): U | undefined {
        return this.incomingState
    }

    addListener(listener: TransitionListener<U, A>) {
        this.listeners.add(listener)
    }

    removeListener(listener: TransitionListener<U, A>) {
        this.listeners.delete(listener)
    }

    presentInitial(): void {
        this.queue(this.observe(), { kind: 'initial' })
    }

    present(request: TransitionRequest, write: PresentedWrite<T>): void {
        const before = this.observe()
        let steps: readonly VisibleStep<T>[] | void = undefined
        try {
            steps = write()
        } finally {
            const after = this.observe()
            if (after.context !== before.context || after.state !== before.state) {
                this.queue(after, request, steps ?? undefined)
            }
        }
    }

    publishNow(kind: TransitionKind, write: () => void): void {
        try {
            write()
        } finally {
            const observed = this.observe()
            this.pending = undefined
            this.show(observed, this.hydrated(observed), { kind, actions: [], intent: 'silent' })
        }
    }

    async settled(): Promise<void> {
        if (!this.running && !this.pending) return
        await new Promise<void>((resolve) => this.waiters.push(resolve))
    }

    private observe(): Observation<T, U> {
        const context = this.deps.source()
        const { state, plan } = context
        // A copy, because a context appends to its actions in place before replacing them
        return { context, state, actions: [...context.actions], plan }
    }

    private hydrated({ context, state }: Observation<T, U>): U {
        return context.runtime.hydrator.hydrateState(state)
    }

    private queue(
        observed: Observation<T, U>,
        request: TransitionRequest,
        steps?: readonly VisibleStep<T>[]
    ) {
        const intent = request.intent ?? DEFAULT_INTENT[request.kind]
        const earlier = this.pending
        this.pending = {
            ...observed,
            kind: request.kind,
            intent: earlier ? this.quietest(earlier.intent, intent) : intent,
            steps: earlier ? this.stepsOfBoth(earlier.steps, steps) : steps
        }
        this.deps.output.setPending(true)
        if (!this.running) {
            this.running = true
            queueMicrotask(() => void this.drain())
        }
    }

    private async drain() {
        try {
            while (this.pending) {
                const change = this.pending
                this.pending = undefined
                const from = this.displayed
                if (
                    from !== undefined &&
                    change.context === this.displayedContext &&
                    sameStoredState(from.dehydrate(), change.state)
                ) {
                    if (change.plan !== this.displayedPlan) this.tell(change, from)
                    continue
                }
                await this.transition(change, from)
            }
        } finally {
            this.running = false
            this.deps.output.setPending(false)
            const waiters = this.waiters
            this.waiters = []
            for (const resolve of waiters) resolve()
        }
    }

    private async transition(change: PendingChange<T, U>, from: U | undefined) {
        const { kind, intent } = change
        const to = this.hydrated(change)
        this.incomingState = to
        try {
            const actions = await this.animate(change, from, to)
            if (this.displayed === from) this.show(change, to, { kind, actions, intent })
        } catch (error) {
            this.deps.onError(error)
        } finally {
            this.incomingState = undefined
        }
    }

    private async animate(
        { context, kind, intent, steps }: PendingChange<T, U>,
        from: U | undefined,
        to: U
    ): Promise<GameAction[]> {
        if (intent === 'silent') return []
        const actions =
            intent === 'state'
                ? []
                : (steps?.map(({ action }) => action) ?? this.actionsBetween(context, from, to))
        try {
            if (from === undefined || actions.length === 0) {
                await this.step({ kind, to, from })
            } else if (steps !== undefined) {
                await this.showSteps(context, from, steps, kind)
            } else {
                await this.replay(context, from, actions, kind)
            }
        } catch (error) {
            this.deps.onError(error)
        }
        return actions
    }

    private async showSteps(
        context: PresentableContext<T, U>,
        from: U,
        steps: readonly VisibleStep<T>[],
        kind: TransitionKind
    ) {
        let prior = from
        for (const { action, state } of steps) {
            const next = context.runtime.hydrator.hydrateState(state)
            await this.step({ kind, to: next, from: prior, action })
            prior = context.runtime.hydrator.hydrateState(state)
        }
    }

    private async replay(
        context: PresentableContext<T, U>,
        from: U,
        actions: GameAction[],
        kind: TransitionKind
    ) {
        const hydrate = (state: T) => context.runtime.hydrator.hydrateState(state)
        let prior = from.dehydrate()
        for (const action of actions) {
            const next = context.engine.applyProcessedAction({
                action: structuredClone(action),
                state: prior,
                game: context.game
            })
            await this.step({ kind, to: hydrate(next), from: hydrate(prior), action })
            prior = next
        }
    }

    private async step(step: { kind: TransitionKind; to: U; from?: U; action?: GameAction }) {
        const animationContext = this.deps.createAnimationContext()
        await Promise.all(
            [...this.listeners].map((listener) => listener({ ...step, animationContext }))
        )
        await animationContext.play()
        animationContext.runAfterAnimations()
    }

    private show(observed: Observation<T, U>, state: U, transition: PresentedTransition) {
        const { context, plan } = observed
        const shown = withEarlierHistory(observed.actions, state, context)
        this.deps.output.publish(state, transition, shown, plan)
        this.displayed = state
        this.displayedContext = context
        this.displayedActions = shown
        this.displayedPlan = plan
    }

    private tell({ context, actions, plan }: Observation<T, U>, state: U) {
        const shown = withEarlierHistory(actions, state, context)
        this.displayedActions = shown
        this.displayedPlan = plan
        this.deps.output.publishActions(shown, plan)
    }

    /**
     * The context on screen gained the history before its loaded window. The state is unchanged,
     * so nothing is presented: the shown actions gain the earlier ones, and a change still waiting
     * or animating gains them when it is shown.
     */
    historyLoaded(): void {
        const context = this.deps.source()
        if (this.displayed === undefined || context !== this.displayedContext) return
        const shown = withEarlierHistory(this.displayedActions, this.displayed, context)
        if (shown === this.displayedActions) return
        this.displayedActions = shown
        this.deps.output.publishActions(shown, this.displayedPlan)
    }

    private actionsBetween(
        context: PresentableContext<T, U>,
        from: U | undefined,
        to: U
    ): GameAction[] {
        if (!from || to.gameId !== from.gameId || to.actionCount < from.actionCount) return []
        return context.actions.filter(
            (action) =>
                action.index !== undefined &&
                action.index >= from.actionCount &&
                action.index < to.actionCount
        )
    }

    // Steps that are told and steps that the context tells do not follow on from each other.
    private stepsOfBoth(
        earlier: readonly VisibleStep<T>[] | undefined,
        later: readonly VisibleStep<T>[] | undefined
    ): readonly VisibleStep<T>[] | undefined {
        if (earlier === undefined && later === undefined) return undefined
        return earlier && later ? [...earlier, ...later] : []
    }

    private quietest(left: TransitionIntent, right: TransitionIntent): TransitionIntent {
        return QUIETNESS[left] <= QUIETNESS[right] ? left : right
    }
}
