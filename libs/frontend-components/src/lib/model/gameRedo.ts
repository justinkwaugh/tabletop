import {
    ActionSource,
    assertExists,
    isInstructedAction,
    PlayerUndoRestriction,
    playerUndoRestriction,
    runs,
    unprocessed,
    Visibility,
    withoutActionPatches,
    type Game,
    type GameAction,
    type GameEngine,
    type GameState,
    type HydratedGameState
} from '@tabletop/common'

export type UndoneAction = {
    action: GameAction
    recorded: GameAction
    machineState: string | undefined
}

export type UndoneActions = {
    nextFirst: UndoneAction[]
    // A replaced declaration regenerates the System Actions after it under new ids (ADR 0008),
    // so the history an Undo left is known by the Action that starts each run.
    recordedRunIds: ReadonlySet<string>
}

export type ReplayQueue = {
    remaining: readonly UndoneAction[]
    anchorRunIds: ReadonlySet<string>
    recordedRunIds: ReadonlySet<string>
    playerId: string
}

export type ReplayStepStatus = 'runnable' | 'resolving' | 'blocked' | 'pending'

export type ReplayStep = {
    id: string
    queueIndex: number
    action: GameAction
    describedAction: GameAction
    status: ReplayStepStatus
    adapted?: boolean
    bridgeActions?: readonly GameAction[]
}

export type ReplayStepResolution =
    | { kind: 'use'; action: GameAction; adapted?: boolean }
    | { kind: 'resolving' }
    | { kind: 'blocked' }

export type ReplayStepResolver<T extends GameState> = (context: {
    state: T
    entry: UndoneAction
}) => ReplayStepResolution | undefined

export type ReplayBridgeResolver<T extends GameState> = (context: {
    state: T
    entry: UndoneAction
    playerId: string
}) => GameAction | undefined

export type ResolvedReplayEntry = {
    action: GameAction
    bridgeActions: readonly GameAction[]
}

export type ReplayPlan<T extends GameState = GameState> = {
    readonly steps: readonly ReplayStep[]
    readonly runnableCount: number
    readonly resolving?: {
        readonly stepId: string
        readonly entry: UndoneAction
        readonly state: T
    }
}

export type ReplayContext<T extends GameState, U extends HydratedGameState<T> & T> = {
    engine: GameEngine<T, U>
    game: Game
    state: T
    perspective?: Visibility.Perspective
    withSupersededAction?: (action: GameAction) => GameAction
    resolveStep?: ReplayStepResolver<T>
    resolveBridge?: ReplayBridgeResolver<T>
}

export type ReplaySimulationInput<
    T extends GameState,
    U extends HydratedGameState<T> & T
> = ReplayContext<T, U> & {
    queue: ReplayQueue
}

export function redoableActions(
    undone: readonly GameAction[],
    afterUndo: readonly GameAction[],
    machineStates?: ReadonlyMap<string, string>
): UndoneAction[] {
    const target = undone.at(0)
    assertExists(target, 'Undo took back no Action')
    const own = undone.filter((action) => action.playerId === target.playerId)
    if (own.some((action) => isInstructedAction(action) || Visibility.isRedactedAction(action))) {
        return []
    }
    const reapplied = new Set(afterUndo.map((action) => action.id))
    return own
        .filter((action) => action.source === ActionSource.User && !reapplied.has(action.id))
        .map((action) => ({
            action: resubmittable(action),
            recorded: withoutActionPatches(action),
            machineState: machineStates?.get(action.id)
        }))
}

export function undoneActionsAt(
    nextFirst: UndoneAction[],
    history: readonly GameAction[]
): UndoneActions {
    return { nextFirst, recordedRunIds: runIds(runs(history)) }
}

export function undoneActionsStanding(
    undone: UndoneActions,
    history: readonly GameAction[]
): UndoneActions | undefined {
    const next = undone.nextFirst.at(0)
    if (next === undefined) return undefined
    assertExists(next.action.playerId, 'A redoable Action has no Player')

    const recorded = runs(history)
    const later = recorded.filter(([first]) => !undone.recordedRunIds.has(first.id))
    const present = runIds(recorded)
    const replaced = new Set(later.map(([first]) => first.supersedesActionId))
    const historyUndone = [...undone.recordedRunIds].some(
        (id) => !present.has(id) && !replaced.has(id)
    )
    const laterActions = later.flat()
    const actedAgain = laterActions.some(
        (action) => action.source === ActionSource.User && action.playerId === next.action.playerId
    )
    if (
        historyUndone ||
        actedAgain ||
        playerUndoRestriction(laterActions, next.action, next.action.playerId)
    ) {
        return undefined
    }
    return { nextFirst: undone.nextFirst, recordedRunIds: present }
}

export function undoneActionsAfterRedo(
    undone: UndoneActions,
    redoneActionId: string,
    history: readonly GameAction[]
): UndoneActions | undefined {
    const recorded = runs(history)
    const redone = recorded.findIndex(([first]) => first.id === redoneActionId)
    const remaining = undone.nextFirst.slice(1)
    if (redone < 0 || remaining.length === 0) return undefined
    return { nextFirst: remaining, recordedRunIds: runIds(recorded.slice(0, redone + 1)) }
}

export function replayQueueFromUndone(
    undone: UndoneActions,
    priorReplay?: ReplayQueue
): ReplayQueue | undefined {
    const first = undone.nextFirst.at(0)
    if (!first) return priorReplay
    assertExists(first.action.playerId, 'A replayable Action has no Player')
    const compatiblePrior =
        priorReplay && priorReplay.playerId === first.action.playerId ? priorReplay : undefined

    if (undone.nextFirst.length === 1) {
        if (!compatiblePrior) return undefined
        const atPriorAnchor = sameRunIds(undone.recordedRunIds, compatiblePrior.anchorRunIds)
        const alreadyInPrior =
            first.machineState !== undefined &&
            compatiblePrior.remaining.some((item) => item.machineState === first.machineState)
        if (first.machineState !== undefined && atPriorAnchor && !alreadyInPrior) {
            return {
                remaining: [first, ...compatiblePrior.remaining],
                anchorRunIds: new Set(compatiblePrior.anchorRunIds),
                recordedRunIds: new Set(undone.recordedRunIds),
                playerId: first.action.playerId
            }
        }
        return compatiblePrior
    }

    const tail = compatiblePrior ? unreachedReplayTail(compatiblePrior, undone) : []
    return {
        remaining: [...undone.nextFirst, ...tail],
        anchorRunIds: new Set(undone.recordedRunIds),
        recordedRunIds: new Set(undone.recordedRunIds),
        playerId: first.action.playerId
    }
}

function unreachedReplayTail(
    prior: ReplayQueue,
    newerUndone: UndoneActions
): readonly UndoneAction[] {
    const coveredStates = new Set<string>()
    for (const entry of newerUndone.nextFirst) {
        if (entry.machineState !== undefined) coveredStates.add(entry.machineState)
    }
    if (coveredStates.size === 0) return []
    const firstMatch = prior.remaining.findIndex(
        (entry) => entry.machineState !== undefined && coveredStates.has(entry.machineState)
    )
    if (firstMatch < 0) {
        return sameRunIds(newerUndone.recordedRunIds, prior.anchorRunIds) ? prior.remaining : []
    }
    let end = firstMatch
    while (end < prior.remaining.length) {
        const state = prior.remaining[end].machineState
        if (state === undefined || !coveredStates.has(state)) break
        end++
    }
    return prior.remaining.slice(end)
}

export function replayQueueStanding(
    queue: ReplayQueue,
    history: readonly GameAction[]
): ReplayQueue | undefined {
    const first = queue.remaining.at(0)
    if (first === undefined) return undefined

    const recorded = runs(history)
    const present = runIds(recorded)
    const later = recorded.filter(([runFirst]) => !queue.recordedRunIds.has(runFirst.id))
    const replacements = new Map<string, string>()
    for (const [runFirst] of later) {
        if (runFirst.supersedesActionId !== undefined) {
            replacements.set(runFirst.supersedesActionId, runFirst.id)
        }
    }

    const nextAnchor = new Set<string>()
    for (const id of queue.anchorRunIds) {
        if (present.has(id)) {
            nextAnchor.add(id)
            continue
        }
        const replacement = replacements.get(id)
        if (replacement !== undefined) {
            nextAnchor.add(replacement)
            continue
        }
        return undefined
    }

    const laterActions = later.flat()
    if (
        laterActions.some((action) => isInstructedAction(action)) ||
        playerUndoRestriction(laterActions, first.action, queue.playerId)
    ) {
        return undefined
    }

    return {
        remaining: queue.remaining,
        anchorRunIds: nextAnchor,
        recordedRunIds: present,
        playerId: queue.playerId
    }
}

export function replayQueueAfterReplay(
    queue: ReplayQueue,
    replayedStepId: string,
    submittedActionId: string,
    history: readonly GameAction[]
): ReplayQueue | undefined {
    const stepIndex = queue.remaining.findIndex((item) => item.recorded.id === replayedStepId)
    if (stepIndex < 0) return undefined
    const recorded = runs(history)
    const submittedIndex = recorded.findIndex(([first]) => first.id === submittedActionId)
    if (submittedIndex < 0) return undefined
    const remaining = queue.remaining.slice(stepIndex + 1)
    if (remaining.length === 0) return undefined
    return replayQueueStanding({ ...queue, remaining }, history)
}

export function replayQueueWithoutAction(
    queue: ReplayQueue,
    actionId: string,
    trimBeforeIndex?: number
): ReplayQueue | undefined {
    const start = trimBeforeIndex ?? 0
    const remaining = queue.remaining.slice(start).filter((item) => item.recorded.id !== actionId)
    if (remaining.length === 0) return undefined
    return { ...queue, remaining }
}

export function resolveReplayEntry<T extends GameState, U extends HydratedGameState<T> & T>({
    entry,
    playerId,
    ...context
}: ReplayContext<T, U> & {
    entry: UndoneAction | undefined
    playerId: string
}): ResolvedReplayEntry | undefined {
    if (!entry) return undefined
    const outcome = simulateStepWithBridge(context, context.state, entry, playerId)
    return outcome.kind === 'runnable'
        ? { action: outcome.action, bridgeActions: outcome.bridgeActions }
        : undefined
}

export function planReplay<T extends GameState, U extends HydratedGameState<T> & T>({
    queue,
    ...context
}: ReplaySimulationInput<T, U>): ReplayPlan<T> | undefined {
    if (queue.remaining.length === 0 || context.state.result !== undefined) return undefined

    const active = findFirstActiveStep(context, queue)
    if (!active) {
        return {
            steps: queue.remaining.map((entry, queueIndex) =>
                makeReplayStep(entry, queueIndex, 'pending')
            ),
            runnableCount: 0
        }
    }

    const { index: firstIndex, outcome: firstOutcome } = active
    const firstEntry = queue.remaining[firstIndex]
    if (firstOutcome.kind === 'resolving') {
        const steps: ReplayStep[] = [
            makeReplayStep(firstEntry, firstIndex, 'resolving'),
            ...queue.remaining
                .slice(firstIndex + 1)
                .map((entry, offset) => makeReplayStep(entry, firstIndex + 1 + offset, 'pending'))
        ]
        return {
            steps,
            runnableCount: 0,
            resolving: {
                stepId: firstEntry.recorded.id,
                entry: firstEntry,
                state: firstOutcome.state
            }
        }
    }

    const steps: ReplayStep[] = [makeRunnableStep(firstEntry, firstIndex, firstOutcome)]
    let simState = firstOutcome.nextState
    let chaining = !firstOutcome.stopsChainAfter
    let resolving: ReplayPlan<T>['resolving']

    for (let index = firstIndex + 1; index < queue.remaining.length; index++) {
        const entry = queue.remaining[index]
        if (!chaining) {
            steps.push(makeReplayStep(entry, index, 'pending'))
            continue
        }
        const outcome = simulateStepWithBridge(context, simState, entry, queue.playerId)
        if (outcome.kind === 'runnable') {
            steps.push(makeRunnableStep(entry, index, outcome))
            simState = outcome.nextState
            if (outcome.stopsChainAfter) chaining = false
            continue
        }
        chaining = false
        if (outcome.kind === 'resolving') {
            resolving = { stepId: entry.recorded.id, entry, state: outcome.state }
            steps.push(makeReplayStep(entry, index, 'resolving'))
            continue
        }
        steps.push(makeReplayStep(entry, index, 'blocked'))
    }

    const runnableCount = steps.filter((step) => step.status === 'runnable').length
    return resolving ? { steps, runnableCount, resolving } : { steps, runnableCount }
}

const MAX_BRIDGE_ACTIONS = 4

type RunnableOutcome<T extends GameState> = {
    kind: 'runnable'
    action: GameAction
    describedAction: GameAction
    nextState: T
    stopsChainAfter: boolean
    adapted: boolean
    bridgeActions: readonly GameAction[]
}

type StepSimulationResult<T extends GameState> =
    RunnableOutcome<T> | { kind: 'resolving'; state: T } | { kind: 'blocked' }

type ActiveStepSimulationResult<T extends GameState> = Exclude<
    StepSimulationResult<T>,
    { kind: 'blocked' }
>

function makeReplayStep(
    entry: UndoneAction,
    queueIndex: number,
    status: Exclude<ReplayStepStatus, 'runnable'>
): ReplayStep {
    return {
        id: entry.recorded.id,
        queueIndex,
        action: entry.action,
        describedAction: entry.recorded,
        status
    }
}

function makeRunnableStep<T extends GameState>(
    entry: UndoneAction,
    queueIndex: number,
    outcome: RunnableOutcome<T>
): ReplayStep {
    return {
        id: entry.recorded.id,
        queueIndex,
        action: outcome.action,
        describedAction: outcome.describedAction,
        status: 'runnable',
        ...(outcome.adapted ? { adapted: true } : {}),
        ...(outcome.bridgeActions.length > 0 ? { bridgeActions: outcome.bridgeActions } : {})
    }
}

function findFirstActiveStep<T extends GameState, U extends HydratedGameState<T> & T>(
    context: ReplayContext<T, U>,
    queue: ReplayQueue
): { index: number; outcome: ActiveStepSimulationResult<T> } | undefined {
    const passes: readonly ((entry: UndoneAction) => StepSimulationResult<T>)[] =
        context.resolveBridge
            ? [
                  (entry) => simulateStep(context, context.state, entry, queue.playerId),
                  (entry) => simulateStepWithBridge(context, context.state, entry, queue.playerId)
              ]
            : [(entry) => simulateStep(context, context.state, entry, queue.playerId)]

    for (const run of passes) {
        for (let index = 0; index < queue.remaining.length; index++) {
            const outcome = run(queue.remaining[index])
            if (outcome.kind !== 'blocked') {
                return { index, outcome }
            }
        }
    }
    return undefined
}

function tryExecuteCandidate<T extends GameState, U extends HydratedGameState<T> & T>(
    context: ReplayContext<T, U>,
    state: T,
    sourceAction: GameAction,
    previewId: string
): { candidate: GameAction; processedActions: GameAction[]; updatedState: T } | undefined {
    const baseAction: GameAction = {
        ...structuredClone(sourceAction),
        id: previewId,
        createdAt: new Date()
    }
    const candidate = context.withSupersededAction
        ? context.withSupersededAction(baseAction)
        : baseAction
    try {
        if (
            !context.engine.accepts({
                action: candidate,
                state,
                game: context.game,
                perspective: context.perspective
            })
        ) {
            return undefined
        }
        const result = context.engine.execute({
            action: candidate,
            state,
            game: context.game,
            perspective: context.perspective
        })
        return {
            candidate,
            processedActions: result.processedActions,
            updatedState: result.updatedState
        }
    } catch {
        return undefined
    }
}

function simulateStepWithBridge<T extends GameState, U extends HydratedGameState<T> & T>(
    context: ReplayContext<T, U>,
    state: T,
    entry: UndoneAction,
    playerId: string
): StepSimulationResult<T> {
    const direct = simulateStep(context, state, entry, playerId)
    if (
        direct.kind !== 'blocked' ||
        !context.resolveBridge ||
        entry.machineState === undefined ||
        state.machineState === entry.machineState ||
        state.result !== undefined
    ) {
        return direct
    }

    let curState = state
    const bridgeActions: GameAction[] = []
    for (let attempt = 0; attempt < MAX_BRIDGE_ACTIONS; attempt++) {
        const bridge = context.resolveBridge({ state: curState, entry, playerId })
        if (!bridge) return { kind: 'blocked' }
        const executed = tryExecuteCandidate(
            context,
            curState,
            bridge,
            `replay-bridge-${entry.recorded.id}-${attempt}`
        )
        if (
            !executed ||
            executed.updatedState.result !== undefined ||
            executed.updatedState.machineState === curState.machineState ||
            playerUndoRestriction(executed.processedActions, executed.candidate, playerId) !==
                undefined ||
            executed.processedActions.some((action) => isInstructedAction(action))
        ) {
            return { kind: 'blocked' }
        }
        bridgeActions.push(bridge)
        curState = executed.updatedState
        if (curState.machineState === entry.machineState) {
            const afterBridge = simulateStep(context, curState, entry, playerId)
            if (afterBridge.kind === 'runnable') {
                return { ...afterBridge, bridgeActions }
            }
            if (afterBridge.kind === 'resolving') {
                return { kind: 'resolving', state: curState }
            }
            return { kind: 'blocked' }
        }
    }
    return { kind: 'blocked' }
}

function simulateStep<T extends GameState, U extends HydratedGameState<T> & T>(
    context: ReplayContext<T, U>,
    state: T,
    entry: UndoneAction,
    playerId: string
): StepSimulationResult<T> {
    if (state.result !== undefined) return { kind: 'blocked' }
    if (entry.machineState === undefined || state.machineState !== entry.machineState) {
        return { kind: 'blocked' }
    }
    const resolution = context.resolveStep?.({ state, entry })
    if (resolution?.kind === 'resolving') return { kind: 'resolving', state }
    if (resolution?.kind === 'blocked') return { kind: 'blocked' }
    const sourceAction = resolution?.kind === 'use' ? resolution.action : entry.action
    const adapted = resolution?.kind === 'use' ? Boolean(resolution.adapted) : false
    const executed = tryExecuteCandidate(
        context,
        state,
        sourceAction,
        `replay-preview-${entry.recorded.id}`
    )
    if (!executed) return { kind: 'blocked' }

    const restriction = playerUndoRestriction(
        executed.processedActions,
        executed.candidate,
        playerId
    )
    if (
        restriction === PlayerUndoRestriction.CalledGame ||
        restriction === PlayerUndoRestriction.OtherPlayersActions
    ) {
        return { kind: 'blocked' }
    }
    const describedAction =
        executed.processedActions.find((action) => action.id === executed.candidate.id) ??
        entry.recorded
    const stopsChainAfter =
        executed.updatedState.result !== undefined ||
        restriction === PlayerUndoRestriction.RevealsInformation ||
        executed.processedActions.some((action) => isInstructedAction(action))
    return {
        kind: 'runnable',
        action: sourceAction,
        describedAction: withoutActionPatches(describedAction),
        nextState: executed.updatedState,
        stopsChainAfter,
        adapted,
        bridgeActions: []
    }
}

function runIds(recorded: readonly GameAction[][]): Set<string> {
    return new Set(recorded.map(([first]) => first.id))
}

function sameRunIds(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
    if (a.size !== b.size) return false
    for (const id of a) {
        if (!b.has(id)) return false
    }
    return true
}

// `metadata` is Processed Action output (docs/DESIGN.md), and the Action a declaration replaced
// is no longer in Action History, so a resubmission carries neither.
function resubmittable(action: GameAction): GameAction {
    const copy = unprocessed(action)
    delete copy.updatedAt
    delete copy.supersedesActionId
    Reflect.deleteProperty(copy, 'metadata')
    return copy
}
