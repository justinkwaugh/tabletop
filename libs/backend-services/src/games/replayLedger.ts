import {
    applyReplayActionEffect,
    assertExists,
    editReplay,
    isReplayExpired,
    mergeReplayOnUndo,
    remapReplayAnchor,
    replayActionEffect,
    redoAfterRollback,
    replayExpiry,
    replayQueueAfterRollback,
    replayWithinByteLimit,
    type ActionReplayContext,
    type GameAction,
    type PlayerReplay,
    type PlayerReplayBranch,
    type PlayerReplayEntry,
    type PlayerReplayState,
    type PlayerReplayUpdate,
    type RemovedActions,
    type ReplayAnchor,
    type ReplayEdit,
    type ReplayEditResult,
    type ReplayRollback,
    type UndoneReplayCapture
} from '@tabletop/common'
import type { ReplacedActions } from '../persistence/stores/gameStore.js'
import type {
    GameReplayMetadata,
    StoredPlayerReplay,
    StoredReplayHolder
} from '../persistence/model/storedReplay.js'

export type ReplayDocuments = ReadonlyMap<string, StoredPlayerReplay | undefined>

export type UserIdByPlayerId = ReadonlyMap<string, string>

export type ReplayMoment = { actionCount: number; now: Date }

export type ReplayPlayerUpdate = { playerId: string; userId: string; update: PlayerReplayUpdate }

export type ReplayLedgerChange = {
    metadata: GameReplayMetadata
    /** The replay document to write for a player, or `null` to delete it. */
    documents: Map<string, StoredPlayerReplay | null>
    updates: ReplayPlayerUpdate[]
}

export type ReplayLedgerPlan = {
    /** Players whose replay document must be read before `finish`. */
    reads: string[]
    finish(documents: ReplayDocuments): ReplayLedgerChange | undefined
}

export type ReplayEditPlan = {
    reads: string[]
    finish(documents: ReplayDocuments): ReplayEditResult & {
        change: ReplayLedgerChange | undefined
    }
}

type Outcome =
    | { kind: 'keep' }
    | { kind: 'remove' }
    | { kind: 'reanchor'; holder: StoredReplayHolder }
    | {
          kind: 'set'
          replay: PlayerReplay | undefined
          rewritesEntries: boolean
          renewsActionHorizon: boolean
      }

type Decision = Outcome | { kind: 'read'; resolve: (held: PlayerReplay | undefined) => Outcome }

const KEEP: Outcome = { kind: 'keep' }
const REMOVE: Outcome = { kind: 'remove' }

export function replayPlanForActions({
    metadata,
    seats,
    actions,
    context,
    midTurnStepIds,
    gameEnded,
    moment
}: {
    metadata: GameReplayMetadata
    seats: UserIdByPlayerId
    actions: readonly GameAction[]
    context?: ActionReplayContext
    midTurnStepIds?: ReadonlySet<string>
    gameEnded: boolean
    moment: ReplayMoment
}): ReplayLedgerPlan | undefined {
    return planFor({
        metadata,
        seats,
        moment,
        playerIds: Object.keys(metadata.holders),
        decide: (playerId, holder) => {
            if (!holder) return KEEP
            if (gameEnded) return REMOVE
            const effect = replayActionEffect(
                {
                    hasRedo: holder.redo !== undefined,
                    hasReplay: holder.replay !== undefined,
                    redoGroupId: holder.redo?.groupId
                },
                { playerId, actions, context, midTurnStepIds }
            )
            if (effect.kind === 'none') return KEEP
            if (effect.kind === 'endRedo') {
                if (!holder.replay) return REMOVE
                return {
                    kind: 'read',
                    resolve: (held) => keptLists({ replay: held?.replay })
                }
            }
            return {
                kind: 'read',
                resolve: (held) => ({
                    kind: 'set',
                    replay:
                        held &&
                        applyReplayActionEffect(held, effect, { actionCount: moment.actionCount }),
                    rewritesEntries: true,
                    renewsActionHorizon: false
                })
            }
        }
    })
}

export function replayPlanForUndo({
    metadata,
    seats,
    capture,
    rollback,
    moment
}: {
    metadata: GameReplayMetadata
    seats: UserIdByPlayerId
    capture: UndoneReplayCapture
    rollback: ReplayRollback
    moment: ReplayMoment
}): ReplayLedgerPlan | undefined {
    return planFor({
        metadata,
        seats,
        moment,
        playerIds: new Set([...Object.keys(metadata.holders), ...capture.entriesByPlayer.keys()]),
        decide: (playerId, holder) => {
            const newlyUndone = capture.entriesByPlayer.get(playerId) ?? []
            const merged = (held: PlayerReplay | undefined) =>
                mergeReplayOnUndo(held, { ...rollback, mode: capture.mode, newlyUndone })
            if (newlyUndone.length > 0) {
                const captured = (held: PlayerReplay | undefined): Outcome => ({
                    kind: 'set',
                    replay: merged(held),
                    rewritesEntries: true,
                    renewsActionHorizon: true
                })
                return holder ? { kind: 'read', resolve: captured } : captured(undefined)
            }
            if (!holder) return KEEP
            const redo =
                holder.redo &&
                redoAfterRollback(
                    holder.redo,
                    { playerId, simultaneousGroupId: holder.redo.groupId },
                    rollback
                )
            const replay = holder.replay && replayQueueAfterRollback(holder.replay, rollback)
            if (holder.redo && !redo) {
                if (!replay) return REMOVE
                return { kind: 'read', resolve: (held) => keptLists(merged(held)) }
            }
            if (redo === holder.redo && replay === holder.replay) return KEEP
            return { kind: 'reanchor', holder: holderWith(holder, redo, replay) }
        }
    })
}

/** For Actions recorded in the same write that takes a declaration out of the history. */
export function replayPlanForReplacement({
    replacing: { undone, redone },
    ...added
}: Parameters<typeof replayPlanForActions>[0] & {
    replacing: ReplacedActions
}): ReplayLedgerPlan | undefined {
    const { metadata, seats, moment } = added
    const [first] = undone
    assertExists(first?.index, 'A replaced Action has no index')
    const removed = {
        firstRemovedIndex: first.index,
        removedCount: undone.length - redone.length
    }
    const moved = planForMovedAnchors({ metadata, seats, removed, moment })?.finish(new Map())
    if (!moved) return replayPlanForActions(added)
    const plan = replayPlanForActions({ ...added, metadata: moved.metadata })
    if (!plan) return { reads: [], finish: () => moved }
    return { reads: plan.reads, finish: (documents) => plan.finish(documents) ?? moved }
}

function planForMovedAnchors({
    metadata,
    seats,
    removed,
    moment
}: {
    metadata: GameReplayMetadata
    seats: UserIdByPlayerId
    removed: RemovedActions
    moment: ReplayMoment
}): ReplayLedgerPlan | undefined {
    return planFor({
        metadata,
        seats,
        moment,
        playerIds: Object.keys(metadata.holders),
        decide: (_playerId, holder) => {
            if (!holder) return KEEP
            const redo = holder.redo && remapReplayAnchor(holder.redo, removed)
            const replay = holder.replay && remapReplayAnchor(holder.replay, removed)
            if (redo === holder.redo && replay === holder.replay) return KEEP
            return { kind: 'reanchor', holder: holderWith(holder, redo, replay) }
        }
    })
}

export function replayPlanForEdit({
    metadata,
    seats,
    playerId,
    userId,
    expectedRevision,
    edit,
    now
}: {
    metadata: GameReplayMetadata
    seats: UserIdByPlayerId
    playerId: string
    userId: string
    expectedRevision: number
    edit: ReplayEdit
    now: Date
}): ReplayEditPlan {
    const moment = {
        actionCount: metadata.holders[playerId]?.expiresAfterActionCount ?? 0,
        now
    }
    const holder = validHolder(metadata, seats, playerId, moment)
    const owned = holder?.userId === userId ? holder : undefined
    return {
        reads: owned ? [playerId] : [],
        finish: (documents) => {
            const state = owned && playerReplayState(playerId, owned, documents.get(playerId))
            if (!owned || !state) {
                return {
                    change: undefined,
                    replayUpdate: { kind: 'cleared', playerId, revision: metadata.epoch },
                    conflict: true
                }
            }
            if (owned.revision !== expectedRevision) {
                return {
                    change: undefined,
                    replayUpdate: { kind: 'replace', state },
                    conflict: true
                }
            }
            const plan = planFor({
                metadata,
                seats,
                moment,
                playerIds: [playerId],
                decide: () => ({
                    kind: 'read',
                    resolve: (held) => ({
                        kind: 'set',
                        replay: held && editReplay(held, edit),
                        rewritesEntries: true,
                        renewsActionHorizon: false
                    })
                })
            })
            const change = plan?.finish(documents)
            const replayUpdate = change?.updates.at(0)?.update
            assertExists(replayUpdate, 'A replay edit changed nothing')
            return { change, replayUpdate, conflict: false }
        }
    }
}

export function validHolder(
    metadata: GameReplayMetadata,
    seats: UserIdByPlayerId,
    playerId: string,
    moment: ReplayMoment
): StoredReplayHolder | undefined {
    const holder = metadata.holders[playerId]
    if (!holder || seats.get(playerId) !== holder.userId) return undefined
    return isReplayExpired(holder, moment.actionCount, moment.now) ? undefined : holder
}

export function playerReplayState(
    playerId: string,
    holder: StoredReplayHolder,
    document: StoredPlayerReplay | undefined
): PlayerReplayState | undefined {
    const replay = heldReplay(holder, document)
    return replay && { ...replay, playerId, revision: holder.revision }
}

function planFor({
    metadata,
    seats,
    moment,
    playerIds,
    decide
}: {
    metadata: GameReplayMetadata
    seats: UserIdByPlayerId
    moment: ReplayMoment
    playerIds: Iterable<string>
    decide: (playerId: string, holder: StoredReplayHolder | undefined) => Decision
}): ReplayLedgerPlan | undefined {
    const decisions = new Map<string, Decision>()
    for (const playerId of playerIds) {
        const holder = validHolder(metadata, seats, playerId, moment)
        const decision = decide(playerId, holder)
        const lapsed = metadata.holders[playerId] !== undefined && holder === undefined
        if (decision.kind === 'keep' && lapsed) decisions.set(playerId, REMOVE)
        else if (decision.kind !== 'keep') decisions.set(playerId, decision)
    }
    if (decisions.size === 0) return undefined

    return {
        reads: [...decisions]
            .filter(
                ([playerId, decision]) =>
                    decision.kind === 'read' &&
                    validHolder(metadata, seats, playerId, moment) !== undefined
            )
            .map(([playerId]) => playerId),
        finish: (documents) => {
            const epoch = metadata.epoch + 1
            const holders = { ...metadata.holders }
            const change: ReplayLedgerChange = {
                metadata: { epoch: metadata.epoch, holders },
                documents: new Map(),
                updates: []
            }
            let reanchored = false
            const remove = (playerId: string) => {
                const previous = metadata.holders[playerId]
                if (!previous) return
                delete holders[playerId]
                change.documents.set(playerId, null)
                change.updates.push({
                    playerId,
                    userId: previous.userId,
                    update: { kind: 'cleared', playerId, revision: epoch }
                })
            }
            for (const [playerId, decision] of decisions) {
                const holder = validHolder(metadata, seats, playerId, moment)
                const outcome =
                    decision.kind === 'read'
                        ? decision.resolve(holder && heldReplay(holder, documents.get(playerId)))
                        : decision
                if (outcome.kind === 'keep') continue
                if (outcome.kind === 'reanchor') {
                    holders[playerId] = outcome.holder
                    reanchored = true
                    continue
                }
                const userId = seats.get(playerId)
                const replay =
                    outcome.kind === 'set' && outcome.replay && outcome.rewritesEntries
                        ? replayWithinByteLimit(outcome.replay)
                        : outcome.kind === 'set'
                          ? outcome.replay
                          : undefined
                if (outcome.kind === 'remove' || !replay || userId === undefined) {
                    remove(playerId)
                    continue
                }
                const expiry = replayExpiry(moment.actionCount, moment.now)
                holders[playerId] = holderWith(
                    {
                        userId,
                        revision: epoch,
                        expiresAt: expiry.expiresAt,
                        expiresAfterActionCount:
                            outcome.renewsActionHorizon || !holder
                                ? expiry.expiresAfterActionCount
                                : holder.expiresAfterActionCount
                    },
                    replay.redo && redoAnchor(replay.redo),
                    replay.replay && anchorOf(replay.replay)
                )
                if (outcome.rewritesEntries) {
                    change.documents.set(playerId, storedEntries(replay, epoch))
                }
                change.updates.push({
                    playerId,
                    userId,
                    update: {
                        kind: 'replace',
                        state: { ...replay, playerId, revision: epoch }
                    }
                })
            }
            if (change.updates.length === 0 && !reanchored) return undefined
            if (change.updates.length > 0) change.metadata = { epoch, holders }
            return change
        }
    }
}

function keptLists(replay: PlayerReplay | undefined): Outcome {
    return { kind: 'set', replay, rewritesEntries: false, renewsActionHorizon: false }
}

function heldReplay(
    holder: StoredReplayHolder,
    document: StoredPlayerReplay | undefined
): PlayerReplay | undefined {
    const branch = (
        anchor: ReplayAnchor | undefined,
        entries: PlayerReplayEntry[] | undefined
    ): PlayerReplayBranch | undefined =>
        anchor && entries && entries.length > 0
            ? reanchored({ remaining: entries, anchorActionIndex: 0 }, anchor)
            : undefined
    const replay: PlayerReplay = {}
    const redo = branch(holder.redo, document?.redo)
    const queue = branch(holder.replay, document?.replay)
    if (redo) replay.redo = redo
    if (queue) replay.replay = queue
    return redo || queue ? replay : undefined
}

function reanchored(branch: PlayerReplayBranch, anchor: ReplayAnchor): PlayerReplayBranch {
    return { remaining: branch.remaining, ...anchorOf(anchor) }
}

function anchorOf(anchor: ReplayAnchor): ReplayAnchor {
    return { anchorActionIndex: anchor.anchorActionIndex }
}

function redoAnchor(redo: PlayerReplayBranch): NonNullable<StoredReplayHolder['redo']> {
    const groupId = redo.remaining.at(0)?.recorded.simultaneousGroupId
    return groupId === undefined ? anchorOf(redo) : { ...anchorOf(redo), groupId }
}

function holderWith(
    base: Pick<StoredReplayHolder, 'userId' | 'revision' | 'expiresAfterActionCount' | 'expiresAt'>,
    redo: StoredReplayHolder['redo'],
    replay: StoredReplayHolder['replay']
): StoredReplayHolder {
    const holder: StoredReplayHolder = {
        userId: base.userId,
        revision: base.revision,
        expiresAfterActionCount: base.expiresAfterActionCount,
        expiresAt: base.expiresAt
    }
    if (redo) holder.redo = redo
    if (replay) holder.replay = replay
    return holder
}

function storedEntries(replay: PlayerReplay, revision: number): StoredPlayerReplay {
    const stored: StoredPlayerReplay = { revision }
    if (replay.redo) stored.redo = replay.redo.remaining
    if (replay.replay) stored.replay = replay.replay.remaining
    return stored
}
