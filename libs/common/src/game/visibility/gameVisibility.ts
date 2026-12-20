import { ActionSource, type GameAction, withoutActionPatches } from '../engine/gameAction.js'
import { applyPatchImmutable, createPatch } from '../engine/statePatch.js'
import { isCallGameAction } from '../engine/callGame.js'
import type {
    ActionCascadeResult,
    ActionResult,
    CanonicalActionCascade,
    CanonicalActionTransition
} from '../engine/gameEngine.js'
import type { GameRuntime } from '../definition/gameDefinition.js'
import type { Game } from '../model/game.js'
import type { GameState } from '../model/gameState.js'
import { assert, assertExists } from '../../util/assertions.js'
import { redactActionRecord, type ActionProjector } from './actionProjector.js'
import {
    createProjectionCache,
    type Perspective,
    type ProjectionContext,
    type ValueProjector
} from './valueProjector.js'

const DEFAULT_YIELD_AFTER_MS = 8

export interface GameVisibility<
    State extends GameState = GameState,
    ProjectedState extends GameState = GameState
> {
    readonly state: ValueProjector<State, ProjectedState>
    readonly actions: ActionProjector
}

export function getGameVisibility<State extends GameState>(
    game: Pick<Game, 'protectedInformation'>,
    runtime: Pick<GameRuntime<State>, 'visibility'>
): GameVisibility<State> | undefined {
    if (game.protectedInformation !== true) return undefined
    assertExists(runtime.visibility, 'Protected Game requires a registered visibility definition')
    return runtime.visibility
}

export interface VisibleActionCascade {
    readonly actions: readonly GameAction[]
}

export interface VisibleActionHistory<ProjectedState extends GameState = GameState> {
    readonly startIndex: number
    readonly currentState: ProjectedState
    readonly actions: readonly GameAction[]
    readonly fullyProjected?: false
}

export interface ActionCascadeProjectionOptions<
    State extends GameState = GameState,
    ProjectedState extends GameState = GameState
> {
    readonly visibility: GameVisibility<State, ProjectedState>
    readonly perspective: Perspective
    readonly game?: Pick<Game, 'config'>
    readonly replay?: ActionReplayContext
}

/** Older artifacts supply this input; projection now uses only its game configuration. */
export interface ActionReplayContext {
    readonly game: Game
    readonly runtime: GameRuntime
}

export interface ActionResultProjectionOptions<
    State extends GameState = GameState,
    ProjectedState extends GameState = GameState
> {
    readonly result: ActionCascadeResult<State>
    readonly visibility?: GameVisibility<State, ProjectedState>
    readonly perspective: Perspective
    readonly game?: Pick<Game, 'config'>
    readonly replay?: ActionReplayContext
}

export interface ActionHistoryProjectionOptions<
    State extends GameState = GameState,
    ProjectedState extends GameState = GameState
> extends ActionCascadeProjectionOptions<State, ProjectedState> {
    readonly startIndex?: number
    readonly currentState: State
    readonly actions: readonly GameAction[]
}

export interface AsyncActionHistoryProjectionOptions<
    State extends GameState = GameState,
    ProjectedState extends GameState = GameState
> extends ActionHistoryProjectionOptions<State, ProjectedState> {
    readonly yieldAfterMs?: number
}

export function projectActionCascade<State extends GameState, ProjectedState extends GameState>(
    actionCascade: CanonicalActionCascade<State>,
    options: ActionCascadeProjectionOptions<State, ProjectedState>
): VisibleActionCascade {
    const context = projectionContext(options)
    const projectOptions = { cache: createProjectionCache() }
    const jsonCache = new WeakMap<object, string>()
    return {
        actions: projectCascade(
            actionCascade,
            options,
            context,
            (state) =>
                options.visibility.state.project(
                    state,
                    options.perspective,
                    context,
                    projectOptions
                ),
            jsonCache
        ).actions
    }
}

function projectCascade<State extends GameState, ProjectedState extends GameState>(
    actionCascade: CanonicalActionCascade<State>,
    options: ActionCascadeProjectionOptions<State, ProjectedState>,
    context: ProjectionContext | undefined,
    projectState: (state: State) => ProjectedState,
    jsonCache: WeakMap<object, string>
): { readonly actions: readonly GameAction[]; readonly finalState: ProjectedState } {
    const before = projectState(actionCascade.before)
    const transitions: CanonicalActionTransition<ProjectedState>[] = []
    let previous = before
    for (const transition of actionCascade.transitions) {
        const after = projectState(transition.after)
        const action = isCallGameAction(transition.action)
            ? withoutActionPatches(transition.action)
            : options.visibility.actions.project(transition.action, options.perspective, context)
        action.forwardPatch = createPatch(previous, after, jsonCache)
        action.undoPatch = createPatch(after, previous, jsonCache)
        transitions.push({ action, after })
        previous = after
    }

    return { actions: transitions.map(({ action }) => action), finalState: previous }
}

interface OrderedAction {
    readonly action: GameAction
    readonly index: number
}

interface HistoryProjectionRunner<ProjectedState extends GameState> {
    step(): boolean
    finish(): VisibleActionHistory<ProjectedState>
}

function createHistoryProjectionRunner<State extends GameState, ProjectedState extends GameState>(
    options: ActionHistoryProjectionOptions<State, ProjectedState>
): HistoryProjectionRunner<ProjectedState> {
    const startIndex = options.startIndex ?? 0
    assert(
        Number.isInteger(startIndex) && startIndex >= 0,
        `Canonical Action History start index must be a non-negative integer, received ${startIndex}`
    )
    assert(
        options.currentState.actionCount === startIndex + options.actions.length,
        `Canonical Action History segment starts at ${startIndex} with ${options.actions.length} Actions but current state has Action count ${options.currentState.actionCount}`
    )

    const indexedActions: OrderedAction[] = options.actions.map((action) => {
        const index = action.index
        assertExists(index, `Canonical Action ${action.id} has no index`)
        return { action, index }
    })
    const orderedActions = indexedActions.toSorted((left, right) => left.index - right.index)
    let expectedIndex = startIndex
    for (const indexedAction of orderedActions) {
        assert(
            indexedAction.index === expectedIndex,
            `Canonical Action ${indexedAction.action.id} has index ${indexedAction.index}, expected ${expectedIndex}`
        )
        expectedIndex += 1
    }

    const context = projectionContext(options)
    const projectOptions = { cache: createProjectionCache() }
    const jsonCache = new WeakMap<object, string>()
    const projectedStates = new WeakMap<State, ProjectedState>()
    const projectStateOnce = (state: State) => {
        let projected = projectedStates.get(state)
        if (projected === undefined) {
            projected = options.visibility.state.project(
                state,
                options.perspective,
                context,
                projectOptions
            )
            projectedStates.set(state, projected)
        }
        return projected
    }

    let before = options.currentState
    const currentState = projectStateOnce(before)
    const projectedCascades: (readonly GameAction[])[] = []
    let end = orderedActions.length
    let failed = false

    const step = (): boolean => {
        if (end <= 0 || failed) return false
        let start = end - 1
        while (start > 0 && orderedActions[start].action.source !== ActionSource.User) start -= 1
        const reversedTransitions: CanonicalActionTransition<State>[] = []
        try {
            for (let index = end - 1; index >= start; index--) {
                const action = orderedActions[index].action
                reversedTransitions.push({ action, after: before })
                assertExists(action.undoPatch, `Canonical Action ${action.id} has no undo patch`)
                before = applyPatchImmutable(before, action.undoPatch)
                assert(
                    before.actionCount === startIndex + index,
                    'Historical Action count mismatch'
                )
            }
            projectedCascades.push(
                projectCascade(
                    { before, transitions: reversedTransitions.toReversed() },
                    options,
                    context,
                    projectStateOnce,
                    jsonCache
                ).actions
            )
        } catch {
            projectedCascades.push(
                orderedActions.slice(0, end).map(({ action }) => redactActionRecord(action))
            )
            failed = true
            return false
        }
        end = start
        return end > 0
    }

    const finish = (): VisibleActionHistory<ProjectedState> => ({
        startIndex,
        currentState,
        actions: projectedCascades.toReversed().flat(),
        ...(failed ? { fullyProjected: false as const } : {})
    })

    return { step, finish }
}

function yieldToEventLoop(): Promise<void> {
    const immediate: unknown = Reflect.get(globalThis, 'setImmediate')
    if (typeof immediate === 'function') {
        return new Promise((resolve) => {
            immediate(resolve)
        })
    }
    return new Promise((resolve) => setTimeout(resolve, 0))
}

export function projectActionHistory<State extends GameState, ProjectedState extends GameState>(
    options: ActionHistoryProjectionOptions<State, ProjectedState>
): VisibleActionHistory<ProjectedState> {
    const runner = createHistoryProjectionRunner(options)
    while (runner.step()) continue
    return runner.finish()
}

export async function projectActionHistoryAsync<
    State extends GameState,
    ProjectedState extends GameState
>(
    options: AsyncActionHistoryProjectionOptions<State, ProjectedState>
): Promise<VisibleActionHistory<ProjectedState>> {
    const yieldAfterMs = options.yieldAfterMs ?? DEFAULT_YIELD_AFTER_MS
    let sliceStart = performance.now()
    const runner = createHistoryProjectionRunner(options)
    while (true) {
        if (performance.now() - sliceStart >= yieldAfterMs) {
            await yieldToEventLoop()
            sliceStart = performance.now()
        }
        if (!runner.step()) break
    }
    return runner.finish()
}

export function projectActionResult<State extends GameState>(
    options: ActionResultProjectionOptions<State, State> & { readonly visibility?: undefined }
): ActionResult<State>
export function projectActionResult<State extends GameState, ProjectedState extends GameState>(
    options: ActionResultProjectionOptions<State, ProjectedState> & {
        readonly visibility: GameVisibility<State, ProjectedState>
    }
): ActionResult<ProjectedState>
export function projectActionResult<State extends GameState, ProjectedState extends GameState>(
    options: ActionResultProjectionOptions<State, ProjectedState>
): ActionResult<State | ProjectedState>
export function projectActionResult<State extends GameState, ProjectedState extends GameState>(
    options: ActionResultProjectionOptions<State, ProjectedState>
): ActionResult<State | ProjectedState> {
    const { result, visibility, perspective } = options

    if (visibility === undefined) {
        return {
            processedActions: result.processedActions,
            updatedState: result.updatedState,
            indexOffset: result.indexOffset
        }
    }

    const context = projectionContext(options)
    const projectOptions = { cache: createProjectionCache() }
    const projectState = (state: State) =>
        visibility.state.project(state, perspective, context, projectOptions)
    const projectedCascade = projectCascade(
        result.actionCascade,
        { visibility, perspective, game: options.game, replay: options.replay },
        context,
        projectState,
        new WeakMap<object, string>()
    )
    const lastTransition = result.actionCascade.transitions.at(-1)
    const finalCanonical =
        lastTransition !== undefined ? lastTransition.after : result.actionCascade.before
    const updatedState =
        result.updatedState === finalCanonical
            ? projectedCascade.finalState
            : projectState(result.updatedState)

    return {
        processedActions: [...projectedCascade.actions],
        updatedState,
        indexOffset: result.indexOffset
    }
}

function projectionContext(
    options: Pick<ActionCascadeProjectionOptions, 'game' | 'replay'>
): ProjectionContext | undefined {
    const game = options.game ?? options.replay?.game
    return game === undefined
        ? undefined
        : { config: Object.isFrozen(game.config) ? game.config : Object.freeze({ ...game.config }) }
}
