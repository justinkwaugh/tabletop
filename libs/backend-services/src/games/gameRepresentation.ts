import {
    isCascadedSystemAction,
    assert,
    assertExists,
    findPlayerForUserId,
    type ActionCascadeResult,
    type CanonicalActionReplay,
    type Game,
    type GameAction,
    type GameRuntime,
    type GameState,
    type GameWithoutState,
    type PlayerPlan,
    type PlayerReplayState,
    type PlayerReplayUpdate,
    GameSyncStatus,
    GameEngine,
    omitGameState,
    type ProcessedActionReplay,
    type User,
    Visibility
} from '@tabletop/common'
import { createHash } from 'node:crypto'

export interface GameRepresentation {
    readonly historyComplete?: boolean
    readonly game: Game
    readonly actions: GameAction[]
    readonly perspective: Visibility.Perspective | undefined
    /** Tells a Game Client this host keeps Redo and Replay lists. */
    readonly hostReplaySupported?: true
    readonly replayState?: PlayerReplayState
    readonly replayRevision?: number
    readonly plan?: PlayerPlan
}

export interface ActionResultsRepresentation {
    readonly game: GameWithoutState
    readonly actions: GameAction[]
    readonly missingActions: GameAction[] | undefined
    readonly checksum: number
    readonly perspective: Visibility.Perspective | undefined
    readonly replayUpdate?: PlayerReplayUpdate
    readonly plan?: PlayerPlan
}

export interface GameSyncRepresentation {
    readonly status: GameSyncStatus
    readonly actions: GameAction[]
    readonly checksum: number
    readonly replayUpdate?: PlayerReplayUpdate
    readonly plan?: PlayerPlan
}

export interface UndoResultsRepresentation {
    readonly game: GameWithoutState
    readonly actionReplay: ProcessedActionReplay
    readonly canonicalReplay: CanonicalActionReplay
    readonly checksum: number
    readonly undoneActions?: GameAction[]
    readonly redoneActions?: GameAction[]
    readonly perspective: Visibility.Perspective | undefined
    readonly replayUpdate?: PlayerReplayUpdate
    readonly plan?: PlayerPlan
}

export function historyProjection({
    game,
    hostView = false,
    visibility: registeredVisibility,
    user
}: {
    game: Game
    hostView?: boolean
    visibility?: Visibility.GameVisibility<GameState>
    user: User
}):
    | { visibility: Visibility.GameVisibility<GameState>; perspective: Visibility.Perspective }
    | undefined {
    const visibility = Visibility.getGameVisibility(game, { visibility: registeredVisibility })
    if (hostView || game.hotseat || visibility === undefined) return undefined
    return { visibility, perspective: derivePerspective({ game, user }) }
}

export function createGameRepresentationEtag({
    canonicalEtag,
    game,
    hostView = false,
    visibility: registeredVisibility,
    replaySeatId,
    user
}: {
    canonicalEtag: string
    game: Game
    hostView?: boolean
    visibility?: Visibility.GameVisibility<GameState>
    /** The seat whose host-kept lists the representation carries, when it carries any. */
    replaySeatId?: string
    user: User
}): string {
    const projection = historyProjection({ game, hostView, visibility: registeredVisibility, user })
    if (projection === undefined && replaySeatId === undefined) return canonicalEtag

    const hash = createHash('sha256').update(canonicalEtag)
    if (projection !== undefined) {
        const { perspective } = projection
        hash.update('\0').update(Visibility.perspectiveKey(perspective))
    }
    if (replaySeatId !== undefined) hash.update('\0replay:').update(replaySeatId)
    return hash.digest('base64url')
}

export interface GameRepresentationOptions {
    game: Game
    actions: GameAction[]
    hostView?: boolean
    includeActions?: boolean
    runtime?: GameRuntime
    visibility?: Visibility.GameVisibility<GameState>
    user: User
    projectedPrefix?: readonly GameAction[]
}

export interface ProjectedGameRepresentation {
    readonly representation: GameRepresentation
    readonly historyFullyProjected: boolean
}

export function createGameRepresentation(options: GameRepresentationOptions): GameRepresentation {
    return projectGameRepresentation(options).representation
}

type PreparedGameProjection =
    | { readonly kind: 'ready'; readonly result: ProjectedGameRepresentation }
    | {
          readonly kind: 'project'
          readonly game: Game
          readonly prefix: readonly GameAction[]
          readonly perspective: Visibility.Perspective
          readonly historyStatus: { readonly historyComplete?: false }
          readonly historyOptions: Visibility.ActionHistoryProjectionOptions<GameState, GameState>
      }

function prepareGameProjection({
    game,
    actions,
    hostView = false,
    includeActions = true,
    runtime,
    visibility: registeredVisibility,
    user,
    projectedPrefix = []
}: GameRepresentationOptions): PreparedGameProjection {
    const historyStatus = includeActions ? {} : { historyComplete: false as const }
    if (game.state !== undefined && runtime !== undefined) {
        new GameEngine(runtime).validateCanonicalState(game.state)
    }
    const projection = historyProjection({ game, hostView, visibility: registeredVisibility, user })
    if (projection === undefined) {
        return {
            kind: 'ready',
            result: {
                representation: { game, actions, perspective: undefined, ...historyStatus },
                historyFullyProjected: true
            }
        }
    }

    const { visibility, perspective } = projection
    if (game.state === undefined) {
        assert(
            actions.length === 0,
            `Cannot project Game ${game.id} Action History without its current state`
        )
        return {
            kind: 'ready',
            result: {
                representation: {
                    game: structuredClone(game),
                    actions: [],
                    perspective,
                    ...historyStatus
                },
                historyFullyProjected: true
            }
        }
    }

    const prefix = includeActions ? projectedPrefix : []
    return {
        kind: 'project',
        game,
        prefix,
        perspective,
        historyStatus,
        historyOptions: {
            game,
            currentState: game.state,
            startIndex: includeActions ? prefix.length : game.state.actionCount,
            actions: actions.slice(prefix.length),
            visibility,
            perspective,
            replay: createActionReplayContext(game, runtime)
        }
    }
}

function finalizeGameProjection(
    prepared: Extract<PreparedGameProjection, { readonly kind: 'project' }>,
    history: Visibility.VisibleActionHistory<GameState>
): ProjectedGameRepresentation {
    const projectedGame: Game = {
        ...structuredClone(omitGameState(prepared.game)),
        state: history.currentState
    }
    return {
        representation: {
            game: projectedGame,
            actions: [...prepared.prefix, ...history.actions],
            perspective: prepared.perspective,
            ...prepared.historyStatus
        },
        historyFullyProjected: history.fullyProjected !== false
    }
}

export function projectGameRepresentation(
    options: GameRepresentationOptions
): ProjectedGameRepresentation {
    const prepared = prepareGameProjection(options)
    if (prepared.kind === 'ready') return prepared.result
    return finalizeGameProjection(
        prepared,
        Visibility.projectActionHistory(prepared.historyOptions)
    )
}

export async function projectGameRepresentationAsync(
    options: GameRepresentationOptions
): Promise<ProjectedGameRepresentation> {
    const prepared = prepareGameProjection(options)
    if (prepared.kind === 'ready') return prepared.result
    const history = await Visibility.projectActionHistoryAsync(prepared.historyOptions)
    return finalizeGameProjection(prepared, history)
}

export function createGameSyncRepresentation({
    game,
    status,
    actions,
    runtime,
    visibility: registeredVisibility,
    user
}: {
    game: Game
    status: GameSyncStatus
    actions: GameAction[]
    runtime?: GameRuntime
    visibility?: Visibility.GameVisibility<GameState>
    user: User
}): GameSyncRepresentation {
    const visibility = Visibility.getGameVisibility(game, { visibility: registeredVisibility })
    const currentState = game.state
    assertExists(currentState, `Cannot represent synchronization for Game ${game.id} without state`)

    if (game.hotseat || visibility === undefined) {
        return { status, actions, checksum: currentState.actionChecksum }
    }

    const history = Visibility.projectActionHistory({
        game: game,
        currentState,
        actions,
        startIndex: currentState.actionCount - actions.length,
        visibility,
        perspective: derivePerspective({ game, user }),
        replay: createActionReplayContext(game, runtime)
    })

    return {
        status,
        actions: [...history.actions],
        checksum: currentState.actionChecksum
    }
}

export function createUndoResultsRepresentation({
    game,
    actionReplay,
    undoneActions,
    redoneActions,
    runtime,
    visibility: registeredVisibility,
    user
}: {
    game: Game
    actionReplay: ProcessedActionReplay
    undoneActions: GameAction[]
    redoneActions: GameAction[]
    runtime?: GameRuntime
    visibility?: Visibility.GameVisibility<GameState>
    user: User
}): UndoResultsRepresentation {
    const visibility = Visibility.getGameVisibility(game, { visibility: registeredVisibility })
    if (game.hotseat || visibility === undefined) {
        return {
            game: omitGameState(game),
            actionReplay,
            canonicalReplay: createLegacyCompatibleReplay(actionReplay),
            checksum: requireGameState(game).actionChecksum,
            undoneActions,
            redoneActions,
            perspective: undefined
        }
    }

    return createUndoResultsRepresentationForPerspective({
        game,
        actionReplay,
        redoneActions,
        runtime,
        visibility,
        perspective: derivePerspective({ game, user })
    })
}

export function projectUndoReplayForPerspective({
    game,
    actionReplay,
    runtime,
    visibility,
    perspective
}: {
    game: Game
    actionReplay: ProcessedActionReplay
    runtime?: GameRuntime
    visibility: Visibility.GameVisibility<GameState>
    perspective: Visibility.Perspective
}): { readonly actionReplay: ProcessedActionReplay; readonly checksum: number } {
    const currentState = requireGameState(game)
    const projectedHistory = Visibility.projectActionHistory({
        game,
        currentState,
        actions: actionReplay.actions,
        startIndex: actionReplay.startIndex,
        visibility,
        perspective,
        replay: createActionReplayContext(game, runtime)
    })
    return {
        actionReplay: {
            startIndex: projectedHistory.startIndex,
            actions: [...projectedHistory.actions]
        },
        checksum: currentState.actionChecksum
    }
}

export function createUndoResultsRepresentationForPerspective({
    game,
    actionReplay,
    redoneActions,
    runtime,
    visibility,
    perspective
}: {
    game: Game
    actionReplay: ProcessedActionReplay
    redoneActions: GameAction[]
    runtime?: GameRuntime
    visibility: Visibility.GameVisibility<GameState>
    perspective: Visibility.Perspective
}): UndoResultsRepresentation {
    const { actionReplay: projectedReplay, checksum } = projectUndoReplayForPerspective({
        game,
        actionReplay,
        runtime,
        visibility,
        perspective
    })
    const projectedActionsById = new Map(
        projectedReplay.actions.map((action) => [action.id, action])
    )
    const projectedRedoneActions = redoneActions.map((action) => {
        const projectedAction = projectedActionsById.get(action.id)
        assertExists(projectedAction, `Redone Action ${action.id} is absent from the replay suffix`)
        return projectedAction
    })

    return {
        game: omitGameState(game),
        actionReplay: projectedReplay,
        canonicalReplay: createLegacyCompatibleReplay(projectedReplay),
        checksum,
        redoneActions: projectedRedoneActions,
        perspective
    }
}

export function createActionResultsRepresentation({
    game,
    result,
    storedActions,
    missingActions,
    priorState,
    runtime,
    visibility: registeredVisibility,
    user
}: {
    game: Game
    result: ActionCascadeResult
    storedActions: GameAction[]
    missingActions: GameAction[]
    priorState: GameState
    runtime?: GameRuntime
    visibility?: Visibility.GameVisibility<GameState>
    user: User
}): ActionResultsRepresentation {
    const visibility = Visibility.getGameVisibility(game, { visibility: registeredVisibility })
    if (game.hotseat || visibility === undefined) {
        const orderedMissingActions = orderActions(missingActions)
        return {
            game: omitGameState(game),
            actions: storedActions,
            missingActions: orderedMissingActions.length > 0 ? orderedMissingActions : undefined,
            checksum: result.updatedState.actionChecksum,
            perspective: undefined
        }
    }

    return createActionResultsRepresentationForPerspective({
        game,
        result,
        storedActions,
        missingActions,
        priorState,
        runtime,
        visibility,
        perspective: derivePerspective({ game, user })
    })
}

export function createActionResultsRepresentationForPerspective({
    game,
    result,
    storedActions,
    missingActions,
    priorState,
    runtime,
    visibility,
    perspective
}: {
    game: Game
    result: ActionCascadeResult
    storedActions: GameAction[]
    missingActions: GameAction[]
    priorState: GameState
    runtime?: GameRuntime
    visibility: Visibility.GameVisibility<GameState>
    perspective: Visibility.Perspective
}): ActionResultsRepresentation {
    const orderedMissingActions = orderActions(missingActions)

    assert(
        result.actionCascade.before.actionCount === priorState.actionCount &&
            result.actionCascade.before.actionChecksum === priorState.actionChecksum,
        'Canonical Action cascade does not begin at the persisted prior state'
    )

    const storedActionsById = new Map(storedActions.map((action) => [action.id, action]))
    assert(
        storedActions.length === result.actionCascade.transitions.length &&
            storedActionsById.size === result.actionCascade.transitions.length,
        'Stored Actions do not match the canonical Action cascade'
    )
    const storedTransitions = result.actionCascade.transitions.map((transition) => {
        const storedAction = storedActionsById.get(transition.action.id)
        assertExists(storedAction, `Canonical Action ${transition.action.id} was not stored`)
        return { action: storedAction, after: transition.after }
    })
    const storedResult: ActionCascadeResult = {
        processedActions: storedTransitions.map((transition) => transition.action),
        updatedState: result.updatedState,
        indexOffset: result.indexOffset,
        actionCascade: {
            before: result.actionCascade.before,
            transitions: storedTransitions
        }
    }
    const projectedResult = Visibility.projectActionResult({
        game: game,
        result: storedResult,
        visibility,
        perspective,
        replay: createActionReplayContext(game, runtime)
    })

    let projectedMissingActions: GameAction[] | undefined
    if (orderedMissingActions.length > 0) {
        const history = Visibility.projectActionHistory({
            game: game,
            currentState: priorState,
            actions: orderedMissingActions,
            startIndex: priorState.actionCount - orderedMissingActions.length,
            visibility,
            perspective,
            replay: createActionReplayContext(game, runtime)
        })
        projectedMissingActions = [...history.actions]
    }

    return {
        game: omitGameState(game),
        actions: projectedResult.processedActions,
        missingActions: projectedMissingActions,
        checksum: result.updatedState.actionChecksum,
        perspective
    }
}

function requireGameState(game: Game): GameState {
    const state = game.state
    assertExists(state, `Cannot represent Game ${game.id} without current state`)
    return state
}

function createLegacyCompatibleReplay(actionReplay: ProcessedActionReplay): CanonicalActionReplay {
    return {
        startIndex: actionReplay.startIndex,
        actions: actionReplay.actions,
        userActions: actionReplay.actions
            .filter((action) => !isCascadedSystemAction(action))
            .map((action) => {
                const legacyAction = structuredClone(action)
                delete legacyAction.undoPatch
                return legacyAction
            })
    }
}

function orderActions(actions: GameAction[]): GameAction[] {
    return actions.toSorted((left, right) => (left.index ?? 0) - (right.index ?? 0))
}

function createActionReplayContext(
    game: Game,
    runtime?: GameRuntime
): Visibility.ActionReplayContext | undefined {
    return runtime === undefined ? undefined : { game, runtime }
}

function derivePerspective({ game, user }: { game: Game; user: User }): Visibility.Perspective {
    const player = findPlayerForUserId(game, user.id)
    if (player === undefined) {
        return { kind: 'spectator' }
    }
    return { kind: 'player', playerId: player.id }
}
