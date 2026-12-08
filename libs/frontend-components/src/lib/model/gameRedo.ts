import {
    ActionSource,
    applyReplayActionEffect,
    assertExists,
    isInstructedAction,
    mergeReplayOnUndo,
    PlayerUndoRestriction,
    playerUndoRestriction,
    remapReplayAnchor,
    replayActionEffect,
    replayHolding,
    runs,
    unprocessed,
    Visibility,
    withoutActionPatches,
    type ActionReplayContext,
    type Game,
    type GameAction,
    type GameEngine,
    type GameState,
    type HydratedGameState,
    type PlayerReplay,
    type PlayerReplayBranch,
    type PlayerReplayUpdate,
    type PlayerReplayEntry,
    type ReplayActionEffect
} from '@tabletop/common'

export type UndoneAction = {
    action: GameAction
    recorded: GameAction
    machineState: string | undefined
}

export type ReplayQueue = {
    remaining: readonly UndoneAction[]
    /** Seats that have played since the queue was left; their steps before then are behind them. */
    movedSeats: ReadonlySet<string>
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

export function undoneAction(entry: PlayerReplayEntry): UndoneAction {
    return {
        action: resubmittable(entry.recorded),
        recorded: entry.recorded,
        machineState: entry.machineState
    }
}

/** A Redo plays its recorded Actions as they were, so every step runs and none is simulated. */
export function planRedo<T extends GameState>(redo: PlayerReplayBranch): ReplayPlan<T> {
    const steps = redo.remaining.map((entry, queueIndex): ReplayStep => {
        const { action, recorded } = undoneAction(entry)
        return {
            id: recorded.id,
            queueIndex,
            action,
            describedAction: recorded,
            status: 'runnable'
        }
    })
    return { steps, runnableCount: steps.length }
}

export function replayQueueOf(
    branch: PlayerReplayBranch | undefined,
    history: readonly GameAction[]
): ReplayQueue | undefined {
    if (!branch || branch.remaining.length === 0) return undefined
    const movedSeats = new Set<string>()
    for (const action of history) {
        if (
            action.source === ActionSource.User &&
            action.playerId !== undefined &&
            action.index !== undefined &&
            action.index >= branch.anchorActionIndex
        ) {
            movedSeats.add(action.playerId)
        }
    }
    return { remaining: branch.remaining.map(undoneAction), movedSeats }
}

export function replayUpdateRevision(update: PlayerReplayUpdate): number {
    return update.kind === 'replace' ? update.state.revision : update.revision
}

export function historyIndexAt(actions: readonly GameAction[], position: number): number {
    return (actions.at(0)?.index ?? 0) + position
}

/** The player whose list it is: a session that acts for several players keeps one list for all. */
export function replayOwner(replay: PlayerReplay): string | undefined {
    return (replay.redo ?? replay.replay)?.remaining.at(0)?.recorded.playerId
}

export type SettledHistory = { ids: readonly string[]; nextIndex: number }

export function settledHistory(
    actions: readonly GameAction[],
    actionCount: number
): SettledHistory {
    return { ids: actions.map((action) => action.id), nextIndex: actionCount }
}

export type ReplayHistoryChange = {
    rollback?: { firstRemovedIndex: number }
    supersede?: { firstRemovedIndex: number; removedCount: number }
    /** Runs recorded since, oldest first. */
    batches: GameAction[][]
}

/** A replaced declaration (ADR 0008) is not a rollback: its later runs come back unchanged. */
export function replayHistoryChange(
    settled: SettledHistory,
    history: readonly GameAction[]
): ReplayHistoryChange | undefined {
    const settledIds = settled.ids
    const actions = sinceFirstSettled(settled, history)
    const limit = Math.min(settledIds.length, actions.length)
    let same = 0
    while (same < limit && settledIds[same] === actions[same].id) same++
    if (same === settledIds.length && same === actions.length) return undefined

    const firstIndex = historyIndexAt(actions, same)
    const added = actions.slice(same)
    if (same === settledIds.length) return { batches: runs(added) }

    // A declaration that cascaded cannot be replaced, so the run that is removed is it alone.
    const replacement = added.findIndex((action) => action.supersedesActionId === settledIds[same])
    const kept = added.slice(0, Math.max(replacement, 0))
    const keptUnchanged =
        settledIds.length - same - 1 === kept.length &&
        kept.every(
            (action, offset) =>
                action.source !== ActionSource.User || settledIds[same + 1 + offset] === action.id
        )
    if (replacement >= 0 && keptUnchanged) {
        return {
            supersede: { firstRemovedIndex: firstIndex, removedCount: 1 },
            batches: runs(added.slice(replacement))
        }
    }
    return { rollback: { firstRemovedIndex: firstIndex }, batches: runs(added) }
}

// A history that opened partial gains its earlier Actions at the front once they load.
function sinceFirstSettled(
    settled: SettledHistory,
    history: readonly GameAction[]
): readonly GameAction[] {
    const first = settled.ids.at(0)
    if (first === undefined) {
        return history.slice(Math.max(settled.nextIndex - historyIndexAt(history, 0), 0))
    }
    if (history.at(0)?.id === first) return history
    const position = history.findIndex((action) => action.id === first)
    return position > 0 ? history.slice(position) : history
}

/** An Action the session submitted itself, with what it told the lists about it. */
export type OwnSubmission = { context: ActionReplayContext | undefined }

export function replayAfterHistoryChange(
    replay: PlayerReplay,
    change: ReplayHistoryChange,
    submissionOf: (actionId: string) => OwnSubmission | undefined
): PlayerReplay | undefined {
    let current: PlayerReplay | undefined = replay
    if (change.rollback) {
        const { firstRemovedIndex } = change.rollback
        current = mergeReplayOnUndo(current, {
            mode: 'redo',
            newlyUndone: [],
            firstRemovedIndex,
            postUndoIndex: firstRemovedIndex
        })
    }
    if (current && change.supersede) {
        const moved = change.supersede
        const remapped = (branch: PlayerReplayBranch | undefined) =>
            branch && { ...branch, ...remapReplayAnchor(branch, moved) }
        const redo = remapped(current.redo)
        const queue = remapped(current.replay)
        current = { ...(redo ? { redo } : {}), ...(queue ? { replay: queue } : {}) }
    }
    for (const batch of change.batches) {
        if (!current) return undefined
        const [submitted] = batch
        const submission = submissionOf(submitted.id)
        // What the session submits is the list's own move, whichever seat it plays.
        const playerId = (submission ? submitted.playerId : undefined) ?? replayOwner(current)
        const lastIndex = batch.at(-1)?.index
        assertExists(playerId, 'A list a session keeps has no entries to name its Player')
        assertExists(lastIndex, 'A recorded Action has no Action Index')
        const effect: ReplayActionEffect = playsAheadOfRedo(current.redo, batch)
            ? { kind: 'endRedo' }
            : replayActionEffect(replayHolding(current), {
                  playerId,
                  actions: batch,
                  context: submission?.context
              })
        current = applyReplayActionEffect(current, effect, { actionCount: lastIndex + 1 })
    }
    return current
}

// An Instructed Action plays its seat's next move, so that seat's step in the Redo no longer
// follows.
function playsAheadOfRedo(
    redo: PlayerReplayBranch | undefined,
    batch: readonly GameAction[]
): boolean {
    if (!redo) return false
    const seats = new Set(redo.remaining.map((entry) => entry.recorded.playerId))
    return batch.some((action) => isInstructedAction(action) && seats.has(action.playerId))
}

export function resolveReplayEntry<T extends GameState, U extends HydratedGameState<T> & T>({
    entry,
    ...context
}: ReplayContext<T, U> & {
    entry: UndoneAction | undefined
}): ResolvedReplayEntry | undefined {
    if (!entry) return undefined
    const outcome = simulateStepWithBridge(context, context.state, entry)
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
    let chainState = firstOutcome.chainsFrom
    let resolving: ReplayPlan<T>['resolving']

    for (let index = firstIndex + 1; index < queue.remaining.length; index++) {
        const entry = queue.remaining[index]
        if (!chainState) {
            steps.push(makeReplayStep(entry, index, 'pending'))
            continue
        }
        const outcome = simulateStepWithBridge(context, chainState, entry)
        chainState = outcome.kind === 'runnable' ? outcome.chainsFrom : undefined
        if (outcome.kind === 'runnable') {
            steps.push(makeRunnableStep(entry, index, outcome))
            continue
        }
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
    /** The state the next step is previewed from; absent when the chain of steps ends here. */
    chainsFrom?: T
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
                  (entry) => simulateStep(context, context.state, entry),
                  (entry) => simulateStepWithBridge(context, context.state, entry)
              ]
            : [(entry) => simulateStep(context, context.state, entry)]

    const candidates = stepsNotBehindAnotherSeat(queue)
    for (const run of passes) {
        for (const index of candidates) {
            const outcome = run(queue.remaining[index])
            if (outcome.kind !== 'blocked') {
                return { index, outcome }
            }
        }
    }
    return undefined
}

/**
 * The steps that may play first. An earlier step is stepped over when it is the same seat's, or
 * when its seat has played since and so left it behind. Another seat's step whose turn has not
 * come is still to be played, and nothing behind it goes first.
 */
function stepsNotBehindAnotherSeat(queue: ReplayQueue): number[] {
    const indexes: number[] = []
    const seatsStillToPlay = new Set<string | undefined>()
    for (const [index, entry] of queue.remaining.entries()) {
        const seat = entry.recorded.playerId
        if (seatsStillToPlay.size > (seatsStillToPlay.has(seat) ? 1 : 0)) continue
        indexes.push(index)
        if (seat === undefined || !queue.movedSeats.has(seat)) seatsStillToPlay.add(seat)
    }
    return indexes
}

type CandidatePreview<T extends GameState> =
    | { kind: 'executed'; candidate: GameAction; processedActions: GameAction[]; updatedState: T }
    | { kind: 'hostOnly' }

// `hostOnly` is an Action the engine accepts but whose outcome reads values this player cannot
// see, such as the reveal a last sealed plan sets off; the host applies it, as for any submission.
function previewCandidate<T extends GameState, U extends HydratedGameState<T> & T>(
    context: ReplayContext<T, U>,
    state: T,
    sourceAction: GameAction,
    previewId: string
): CandidatePreview<T> | undefined {
    const baseAction: GameAction = {
        ...structuredClone(sourceAction),
        id: previewId,
        createdAt: new Date()
    }
    const candidate = context.withSupersededAction
        ? context.withSupersededAction(baseAction)
        : baseAction
    const submission = { action: candidate, state, game: context.game }
    try {
        if (!context.engine.accepts({ ...submission, perspective: context.perspective })) {
            return undefined
        }
    } catch {
        return undefined
    }
    try {
        const result = context.engine.execute({ ...submission, perspective: context.perspective })
        return {
            kind: 'executed',
            candidate,
            processedActions: result.processedActions,
            updatedState: result.updatedState
        }
    } catch (error) {
        return Visibility.isUnavailableProjectedValueError(error) ? { kind: 'hostOnly' } : undefined
    }
}

function simulateStepWithBridge<T extends GameState, U extends HydratedGameState<T> & T>(
    context: ReplayContext<T, U>,
    state: T,
    entry: UndoneAction
): StepSimulationResult<T> {
    const playerId = entry.recorded.playerId
    const direct = simulateStep(context, state, entry)
    if (
        direct.kind !== 'blocked' ||
        playerId === undefined ||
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
        const executed = previewCandidate(
            context,
            curState,
            bridge,
            `replay-bridge-${entry.recorded.id}-${attempt}`
        )
        if (
            executed?.kind !== 'executed' ||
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
            const afterBridge = simulateStep(context, curState, entry)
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
    entry: UndoneAction
): StepSimulationResult<T> {
    const playerId = entry.recorded.playerId
    if (playerId === undefined || state.result !== undefined) return { kind: 'blocked' }
    if (entry.machineState === undefined || state.machineState !== entry.machineState) {
        return { kind: 'blocked' }
    }
    const resolution = context.resolveStep?.({ state, entry })
    if (resolution?.kind === 'resolving') return { kind: 'resolving', state }
    if (resolution?.kind === 'blocked') return { kind: 'blocked' }
    const sourceAction = resolution?.kind === 'use' ? resolution.action : entry.action
    const adapted = resolution?.kind === 'use' ? Boolean(resolution.adapted) : false
    const preview = previewCandidate(
        context,
        state,
        sourceAction,
        `replay-preview-${entry.recorded.id}`
    )
    if (!preview) return { kind: 'blocked' }
    const runnable = { kind: 'runnable', action: sourceAction, adapted, bridgeActions: [] } as const
    if (preview.kind === 'hostOnly') {
        return { ...runnable, describedAction: withoutActionPatches(entry.recorded) }
    }

    const restriction = playerUndoRestriction(preview.processedActions, preview.candidate, playerId)
    if (
        restriction === PlayerUndoRestriction.CalledGame ||
        restriction === PlayerUndoRestriction.OtherPlayersActions
    ) {
        return { kind: 'blocked' }
    }
    const describedAction =
        preview.processedActions.find((action) => action.id === preview.candidate.id) ??
        entry.recorded
    const endsChain =
        preview.updatedState.result !== undefined ||
        restriction === PlayerUndoRestriction.RevealsInformation ||
        preview.processedActions.some((action) => isInstructedAction(action))
    return {
        ...runnable,
        describedAction: withoutActionPatches(describedAction),
        ...(endsChain ? {} : { chainsFrom: preview.updatedState })
    }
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
