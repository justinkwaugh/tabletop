import {
    MAX_REPLAY_ENTRIES,
    MAX_REPLAY_UNCOMPRESSED_BYTES,
    type ActionReplayContext,
    type PlayerReplay,
    type PlayerReplayBranch,
    type PlayerReplayEntry,
    type ReplayAnchor,
    type ReplayEdit
} from '../model/playerReplay.js'
import { isRedactedAction } from '../visibility/actionProjector.js'
import { isInstructedAction } from './actionHistory.js'
import { ActionSource, withoutActionPatches, type GameAction } from './gameAction.js'
import {
    ActionRelation,
    redoStandsThrough,
    relationTo,
    type RelatedAction,
    type RelationSubject
} from './actionRelations.js'

export const REPLAY_EXPIRY_ACTIONS = 200
export const REPLAY_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000

export type ReplayCaptureKind = 'undo' | 'undoVote' | 'adminUndo'
export type ReplayUndoMode = 'redo' | 'replay'

export type UndoneReplayCapture = {
    mode: ReplayUndoMode
    entriesByPlayer: Map<string, PlayerReplayEntry[]>
}

export type ReplayRollback = {
    firstRemovedIndex: number
    postUndoIndex: number
    /** Where it is not known, a Redo ends with any rollback below it. */
    takenBack?: TakenBackActions
}

export type TakenBackActions = {
    undone: readonly (RelatedAction & Pick<GameAction, 'id'>)[]
    reappliedIds: ReadonlySet<string>
}

export type ReplayHolding = {
    hasRedo: boolean
    hasReplay: boolean
    redoGroupId?: string
}

export type ReplayActionEffect =
    | { kind: 'none' }
    | { kind: 'endRedo' }
    | { kind: 'consumeRedo'; undoneActionId: string }
    | { kind: 'promoteRedo'; replayStepId?: string }
    | { kind: 'consumeReplay'; undoneActionId: string }

export type ReplayExpiry = {
    expiresAfterActionCount: number
    /** Epoch milliseconds, so a holder survives JSON caching unchanged. */
    expiresAt: number
}

function capturedEntry(
    seen: GameAction,
    machineStates: ReadonlyMap<string, string> | undefined
): PlayerReplayEntry {
    const machineState = machineStates?.get(seen.id)
    const entry: PlayerReplayEntry = { recorded: withoutActionPatches(seen) }
    if (machineState !== undefined) entry.machineState = machineState
    return entry
}

export type UndoneRedoRun = {
    entries: PlayerReplayEntry[]
    /** Later undone moves are left out, so a Redo held from before no longer follows on. */
    cutShort: boolean
}

/**
 * What a session that plays every seat can redo after its own Undo: the undone moves of all
 * seats in the order they were played. One seat's moves alone would not replay, since the
 * others' fall between them. The run stops where a Redo ends: before an Instructed Action,
 * which plays itself, and at a reveal.
 */
export function undoneRedoRun({
    undone,
    reappliedIds,
    machineStates
}: {
    undone: readonly GameAction[]
    reappliedIds: ReadonlySet<string>
    machineStates?: ReadonlyMap<string, string>
}): UndoneRedoRun {
    const entries: PlayerReplayEntry[] = []
    for (const action of undone) {
        if (reappliedIds.has(action.id)) continue
        if (isInstructedAction(action) || isRedactedAction(action)) {
            return { entries, cutShort: true }
        }
        if (action.source === ActionSource.User && action.playerId !== undefined) {
            entries.push(capturedEntry(action, machineStates))
        }
        if (action.revealsInfo) return { entries, cutShort: true }
    }
    return { entries, cutShort: false }
}

export function undoneReplayEntries({
    kind,
    undone,
    reappliedIds,
    machineStates,
    project
}: {
    kind: ReplayCaptureKind
    undone: readonly GameAction[]
    reappliedIds: ReadonlySet<string>
    machineStates?: ReadonlyMap<string, string>
    project?: (action: GameAction) => GameAction
}): UndoneReplayCapture {
    const entriesByPlayer = new Map<string, PlayerReplayEntry[]>()
    const playersWithUnreplayableMoves = new Set<string>()
    for (const action of undone) {
        const playerId = action.playerId
        if (playerId === undefined) continue
        if (isInstructedAction(action)) {
            playersWithUnreplayableMoves.add(playerId)
            continue
        }
        const seen = project ? project(action) : action
        if (isRedactedAction(seen)) {
            playersWithUnreplayableMoves.add(playerId)
            continue
        }
        if (action.source !== ActionSource.User || reappliedIds.has(action.id)) continue
        const entries = entriesByPlayer.get(playerId) ?? []
        entries.push(capturedEntry(seen, machineStates))
        entriesByPlayer.set(playerId, entries)
    }

    const mode: ReplayUndoMode =
        kind === 'undoVote' || (kind === 'adminUndo' && entriesByPlayer.size > 1)
            ? 'replay'
            : 'redo'
    if (mode === 'redo') {
        for (const playerId of playersWithUnreplayableMoves) entriesByPlayer.delete(playerId)
    }
    return { mode, entriesByPlayer }
}

export function replayBranchSurvivesRollback(
    anchorActionIndex: number,
    firstRemovedIndex: number
): boolean {
    return firstRemovedIndex >= anchorActionIndex
}

/**
 * A queue outlasts a rollback below its anchor, whoever's moves the rollback took: it starts again
 * from where the rollback left the history.
 */
export function replayQueueAfterRollback<A extends ReplayAnchor>(
    queue: A,
    { firstRemovedIndex, postUndoIndex }: ReplayRollback
): A {
    return replayBranchSurvivesRollback(queue.anchorActionIndex, firstRemovedIndex)
        ? queue
        : { ...queue, anchorActionIndex: postUndoIndex }
}

/**
 * A Redo outlives a rollback below its anchor where all that it took back would not have ended the
 * Redo by being played: what others undid within its own Simultaneous Action Group.
 */
export function redoAfterRollback<A extends ReplayAnchor>(
    redo: A,
    subject: RelationSubject,
    { firstRemovedIndex, postUndoIndex, takenBack }: ReplayRollback
): A | undefined {
    if (replayBranchSurvivesRollback(redo.anchorActionIndex, firstRemovedIndex)) return redo
    if (!takenBack) return undefined
    const { undone, reappliedIds } = takenBack
    return redoStandsThrough(undone, subject, reappliedIds)
        ? { ...redo, anchorActionIndex: postUndoIndex }
        : undefined
}

export function mergeReplayOnUndo(
    existing: PlayerReplay | undefined,
    {
        mode,
        newlyUndone,
        ...rollback
    }: ReplayRollback & { mode: ReplayUndoMode; newlyUndone: readonly PlayerReplayEntry[] }
): PlayerReplay | undefined {
    const { postUndoIndex } = rollback
    const priorReplay = existing?.replay
    const queue = priorReplay && replayQueueAfterRollback(priorReplay, rollback)

    if (newlyUndone.length === 0) {
        const redo = existing?.redo
        const next = redo?.remaining.at(0)?.recorded
        return compactReplay({
            redo: redo && next && redoAfterRollback(redo, next, rollback),
            replay: queue
        })
    }

    const chain = branchAt([...newlyUndone, ...(existing?.redo?.remaining ?? [])], postUndoIndex)
    if (mode === 'redo') return compactReplay({ redo: chain, replay: queue })

    if (!priorReplay) return { replay: chain }
    const tail =
        queue === priorReplay ? unreachedReplayTail(priorReplay, chain) : priorReplay.remaining
    return { replay: branchAt([...chain.remaining, ...tail], postUndoIndex) }
}

export type RemovedActions = { firstRemovedIndex: number; removedCount: number }

/**
 * Where an anchor sits after a declaration below it was replaced (ADR 0008). The declaration's run
 * is removed and every later run is regenerated unchanged, so later indexes move down by its length.
 */
export function remapReplayAnchor<A extends ReplayAnchor>(
    anchored: A,
    { firstRemovedIndex, removedCount }: RemovedActions
): A {
    if (replayBranchSurvivesRollback(anchored.anchorActionIndex, firstRemovedIndex)) return anchored
    return { ...anchored, anchorActionIndex: anchored.anchorActionIndex - removedCount }
}

export function replayHolding(replay: PlayerReplay | undefined): ReplayHolding {
    const holding: ReplayHolding = {
        hasRedo: replay?.redo !== undefined,
        hasReplay: replay?.replay !== undefined
    }
    const groupId = replay?.redo?.remaining.at(0)?.recorded.simultaneousGroupId
    if (groupId !== undefined) holding.redoGroupId = groupId
    return holding
}

export function replayActionEffect(
    holding: ReplayHolding,
    {
        playerId,
        actions,
        context,
        midTurnStepIds
    }: {
        playerId: string
        actions: readonly GameAction[]
        context?: ActionReplayContext
        midTurnStepIds?: ReadonlySet<string>
    }
): ReplayActionEffect {
    if (!holding.hasRedo && !holding.hasReplay) return { kind: 'none' }
    const redo = { playerId, simultaneousGroupId: holding.redoGroupId, midTurnStepIds }
    const acted = actions.some(
        (action, position) =>
            action.source === ActionSource.User &&
            action.playerId === playerId &&
            relationTo(redo, actions, position) !== ActionRelation.Planned
    )
    if (holding.hasRedo) {
        const instructionPlayed = actions.some(
            (action) => isInstructedAction(action) && action.playerId === playerId
        )
        if (instructionPlayed || actions.some((action) => action.revealsInfo)) {
            return { kind: 'endRedo' }
        }
        if (!acted) {
            return { kind: redoStandsThrough(actions, redo) ? 'none' : 'endRedo' }
        }
        if (context?.kind === 'redo') {
            return { kind: 'consumeRedo', undoneActionId: context.undoneActionId }
        }
        return context?.kind === 'replayStep'
            ? { kind: 'promoteRedo', replayStepId: context.undoneActionId }
            : { kind: 'promoteRedo' }
    }
    if (acted && context?.kind === 'replayStep') {
        return { kind: 'consumeReplay', undoneActionId: context.undoneActionId }
    }
    return { kind: 'none' }
}

export function applyReplayActionEffect(
    replay: PlayerReplay,
    effect: ReplayActionEffect,
    after: { actionCount: number }
): PlayerReplay | undefined {
    switch (effect.kind) {
        case 'none':
            return compactReplay(replay)
        case 'endRedo':
            return compactReplay({ replay: replay.replay })
        case 'consumeRedo': {
            const redo = replay.redo
            if (redo?.remaining.at(0)?.recorded.id !== effect.undoneActionId) {
                return replayAfterDivergence(replay)
            }
            const remaining = redo.remaining.slice(1)
            return compactReplay({
                redo: remaining.length > 0 ? branchAt(remaining, after.actionCount) : undefined,
                replay: replay.replay
            })
        }
        case 'promoteRedo':
            return replayAfterDivergence(replay, effect.replayStepId)
        case 'consumeReplay':
            return compactReplay({
                redo: replay.redo,
                replay: branchPast(replay.replay, effect.undoneActionId)
            })
    }
}

export function promoteRedo(
    redo: PlayerReplayBranch,
    priorReplay: PlayerReplayBranch | undefined
): PlayerReplayBranch | undefined {
    const first = redo.remaining.at(0)
    if (!first) return priorReplay
    if (redo.remaining.length > 1) {
        const tail = priorReplay ? unreachedReplayTail(priorReplay, redo) : []
        return branchAt([...redo.remaining, ...tail], redo.anchorActionIndex)
    }
    if (!priorReplay) return undefined
    const continuesPrior =
        first.machineState !== undefined &&
        redo.anchorActionIndex === priorReplay.anchorActionIndex &&
        !priorReplay.remaining.some((entry) => entry.machineState === first.machineState)
    if (!continuesPrior) return priorReplay
    return branchAt([first, ...priorReplay.remaining], priorReplay.anchorActionIndex)
}

function queueWithoutRedo(replay: PlayerReplay): PlayerReplayBranch | undefined {
    return replay.redo ? promoteRedo(replay.redo, replay.replay) : replay.replay
}

export function editReplay(replay: PlayerReplay, edit: ReplayEdit): PlayerReplay | undefined {
    return edit.kind === 'clear'
        ? clearReplayQueue(replay)
        : dismissReplayEntry(replay, edit.actionId, edit.trimBeforeIndex)
}

function dismissReplayEntry(
    replay: PlayerReplay,
    actionId: string,
    trimBeforeIndex = 0
): PlayerReplay | undefined {
    const skipsRedo =
        replay.redo?.remaining.some((entry) => entry.recorded.id === actionId) ?? false
    const queue = skipsRedo ? queueWithoutRedo(replay) : replay.replay
    if (!queue) return compactReplay(skipsRedo ? {} : replay)
    const remaining = queue.remaining
        .slice(skipsRedo ? 0 : trimBeforeIndex)
        .filter((entry) => entry.recorded.id !== actionId)
    return compactReplay({
        redo: skipsRedo ? undefined : replay.redo,
        replay: remaining.length > 0 ? { ...queue, remaining } : undefined
    })
}

function clearReplayQueue(replay: PlayerReplay): PlayerReplay | undefined {
    return compactReplay({ redo: replay.redo })
}

export function replayExpiry(actionCount: number, now: Date): ReplayExpiry {
    return {
        expiresAfterActionCount: actionCount + REPLAY_EXPIRY_ACTIONS,
        expiresAt: now.getTime() + REPLAY_EXPIRY_MS
    }
}

export function isReplayExpired(expiry: ReplayExpiry, actionCount: number, now: Date): boolean {
    return actionCount > expiry.expiresAfterActionCount || now.getTime() > expiry.expiresAt
}

export function replayWithinByteLimit(
    replay: PlayerReplay,
    maxBytes = MAX_REPLAY_UNCOMPRESSED_BYTES
): PlayerReplay | undefined {
    const encoder = new TextEncoder()
    let budget = maxBytes
    const fitting = (branch: PlayerReplayBranch | undefined) => {
        if (!branch) return undefined
        const remaining: PlayerReplayEntry[] = []
        for (const entry of branch.remaining) {
            budget -= encoder.encode(JSON.stringify(entry)).length
            if (budget < 0) break
            remaining.push(entry)
        }
        return remaining.length > 0 ? { ...branch, remaining } : undefined
    }
    const redo = fitting(replay.redo)
    return compactReplay({ redo, replay: fitting(replay.replay) })
}

function replayAfterDivergence(
    replay: PlayerReplay,
    replayStepId?: string
): PlayerReplay | undefined {
    const queue = queueWithoutRedo(replay)
    return compactReplay({
        replay: replayStepId === undefined ? queue : branchPast(queue, replayStepId)
    })
}

function unreachedReplayTail(
    prior: PlayerReplayBranch,
    newer: PlayerReplayBranch
): readonly PlayerReplayEntry[] {
    const covered = new Set<string>()
    for (const entry of newer.remaining) {
        if (entry.machineState !== undefined) covered.add(entry.machineState)
    }
    if (covered.size === 0) return []
    const isCovered = (entry: PlayerReplayEntry) =>
        entry.machineState !== undefined && covered.has(entry.machineState)
    const firstMatch = prior.remaining.findIndex(isCovered)
    if (firstMatch < 0) {
        return newer.anchorActionIndex === prior.anchorActionIndex ? prior.remaining : []
    }
    let end = firstMatch
    while (end < prior.remaining.length && isCovered(prior.remaining[end])) end++
    return prior.remaining.slice(end)
}

function branchPast(
    branch: PlayerReplayBranch | undefined,
    actionId: string
): PlayerReplayBranch | undefined {
    if (!branch) return undefined
    const position = branch.remaining.findIndex((entry) => entry.recorded.id === actionId)
    if (position < 0) return branch
    const remaining = branch.remaining.slice(position + 1)
    return remaining.length > 0 ? { ...branch, remaining } : undefined
}

function branchAt(
    entries: readonly PlayerReplayEntry[],
    anchorActionIndex: number
): PlayerReplayBranch {
    return { remaining: entries.slice(0, MAX_REPLAY_ENTRIES), anchorActionIndex }
}

export function compactReplay(replay: PlayerReplay): PlayerReplay | undefined {
    const compact: PlayerReplay = {}
    if (replay.redo) compact.redo = replay.redo
    if (replay.replay) compact.replay = replay.replay
    return compact.redo || compact.replay ? compact : undefined
}
