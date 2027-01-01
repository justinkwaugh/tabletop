import {
    ActionSource,
    applyReplayActionEffect,
    assertExists,
    GameEngine,
    isOtherPlayersGroupAction,
    latestPlayerUndoTarget,
    mergeReplayOnUndo,
    replayActionEffect,
    replayHolding,
    undoneReplayEntries,
    unprocessed,
    type ActionReplayContext,
    type Game,
    type GameAction,
    type PlayerReplay,
    type PlayerReplayState,
    type PlayerReplayUpdate,
    type ReplayCaptureKind
} from '@tabletop/common'
import { Value } from 'typebox/value'
import { FeudumRuntime } from '../definition/runtime.js'
import type { FeudumProjectedState } from '../model/gameState.js'
import { asPlayer, asStored, recordFor } from './protected.js'
import type { Table } from './table.js'
import { undoAction, withoutRowId } from './walk.js'

const engine = new GameEngine(FeudumRuntime)

export interface PlayedTable {
    readonly game: Game
    readonly state: FeudumProjectedState
    readonly played: readonly GameAction[]
}

export interface TakenBack {
    readonly state: FeudumProjectedState
    readonly retained: readonly GameAction[]
    readonly undone: readonly GameAction[]
    readonly redone: readonly GameAction[]
    readonly machineStates: ReadonlyMap<string, string>
}

/**
 * ADR 0007 As a host undoes: all from the target on, then what others sent at once with it again.
 */
export function takeBack({ game, state, played }: PlayedTable, target: GameAction): TakenBack {
    const position = played.findIndex(({ id }) => id === target.id)
    const undone = played.slice(position)
    const machineStates = new Map<string, string>()
    let table = undone.reduceRight((after, action) => {
        const before = undoAction(action, after)
        machineStates.set(action.id, before.machineState)
        return before
    }, state)
    const reapplied = undone
        .slice(1)
        .filter((action) => isOtherPlayersGroupAction(action, target))
        .map((action) => {
            const copy = structuredClone(action)
            delete copy.index
            delete copy.undoPatch
            return copy
        })
    const redone: GameAction[] = []
    for (const action of engine.actionsAfterUndo({
        undone: target,
        state: table,
        game,
        reapplied
    })) {
        const result = engine.executeCanonicalAction({ game, state: table, action })
        table = result.updatedState
        redone.push(...result.processedActions)
    }
    return { state: table, retained: played.slice(0, position), undone, redone, machineStates }
}

/** docs/user-interactions.md, Redo: the Action a list's entry submits again, under an id of its own. */
export function submittedAgain(recorded: GameAction): GameAction {
    const action = unprocessed(recorded)
    delete action.updatedAt
    delete action.supersedesActionId
    Reflect.deleteProperty(action, 'metadata')
    action.id = `${recorded.id}-again`
    return action
}

/** A State less its row id and its checksum, which is made of Action ids. */
export function positionOf(state: FeudumProjectedState): unknown {
    const { actionChecksum: _checksum, ...position } = withoutRowId(state)
    return asStored(position)
}

/**
 * R-4.12.3 Each serf's Collect is its own turn, so the turns the answers took stand in the order
 * they came.
 */
export function withAnswersSorted(
    state: FeudumProjectedState,
    { index: from }: GameAction
): unknown {
    assertExists(from, 'An Action in the history has an index')
    const { series } = state.turnManager
    const answers = series.filter(({ start }) => start >= from)
    return [
        answers.map(({ start, end }) => ({ start, end })),
        answers.map(({ playerId }) => playerId).toSorted(),
        positionOf({
            ...state,
            turnManager: {
                ...state.turnManager,
                series: series.filter(({ start }) => start < from)
            }
        })
    ]
}

/** What an Action did and said, less its id, its clock and its patches. */
export function deedOf(action: GameAction): unknown {
    const { id: _id, createdAt: _at, undoPatch: _undo, forwardPatch: _forward, ...deed } = action
    return asStored(deed)
}

interface HeldLists {
    readonly revision: number
    readonly replay: PlayerReplay
}

/**
 * docs/host-side-replay.md, State Transition Rules. Unlike the host's, these lists never expire,
 * have no byte limit and are kept for hotseat too.
 */
export class SeatLists {
    private epoch = 0
    private readonly held = new Map<string, HeldLists>()

    of(playerId: string): PlayerReplay | undefined {
        return this.held.get(playerId)?.replay
    }

    revisionOf(playerId: string): number {
        return this.held.get(playerId)?.revision ?? this.epoch
    }

    stateOf(playerId: string): PlayerReplayState | undefined {
        const held = this.held.get(playerId)
        return held && { ...held.replay, playerId, revision: held.revision }
    }

    updateSince(playerId: string, revision: number): PlayerReplayUpdate | undefined {
        if (this.revisionOf(playerId) <= revision) {
            return undefined
        }
        const state = this.stateOf(playerId)
        return state
            ? { kind: 'replace', state }
            : { kind: 'cleared', playerId, revision: this.epoch }
    }

    rolledBack(game: Game, back: TakenBack, target: GameAction, kind: ReplayCaptureKind): void {
        const { undone, redone, machineStates, state } = back
        const { mode, entriesByPlayer } = undoneReplayEntries({
            kind,
            undone,
            reappliedIds: new Set(redone.map(({ id }) => id)),
            machineStates,
            project: (action) =>
                action.playerId === undefined
                    ? action
                    : recordFor(action, asPlayer(action.playerId), { game })
        })
        const { index } = target
        assertExists(index, 'An Action in the history has an index')
        this.change(
            game.players.map(({ id }) => id),
            (replay, playerId) =>
                mergeReplayOnUndo(replay, {
                    mode,
                    newlyUndone: entriesByPlayer.get(playerId) ?? [],
                    firstRemovedIndex: index,
                    postUndoIndex: state.actionCount
                })
        )
    }

    added(
        [sent, ...cascade]: readonly GameAction[],
        { actionCount, result }: FeudumProjectedState,
        context?: ActionReplayContext
    ): void {
        this.change([...this.held.keys()], (replay, playerId) => {
            if (!replay || result !== undefined) {
                return undefined
            }
            const effect = replayActionEffect(replayHolding(replay), {
                playerId,
                actions: [sent, ...cascade],
                ...(playerId === sent.playerId && context ? { context } : {})
            })
            return applyReplayActionEffect(replay, effect, { actionCount })
        })
    }

    private change(
        playerIds: readonly string[],
        next: (replay: PlayerReplay | undefined, playerId: string) => PlayerReplay | undefined
    ): void {
        const revision = this.epoch + 1
        for (const playerId of playerIds) {
            const held = this.of(playerId)
            const replay = next(held, playerId)
            if (Value.Equal(replay, held)) {
                continue
            }
            this.epoch = revision
            if (replay) {
                this.held.set(playerId, { revision, replay })
            } else {
                this.held.delete(playerId)
            }
        }
    }
}

/** A table whose host keeps each seat's Redo and Replay lists. */
export class ReversibleTable implements PlayedTable {
    readonly game: Game
    state: FeudumProjectedState
    played: GameAction[]
    private readonly lists = new SeatLists()

    constructor({ game, state, played }: PlayedTable) {
        this.game = game
        this.state = state
        this.played = [...played]
    }

    listsOf(playerId: string): PlayerReplay | undefined {
        return this.lists.of(playerId)
    }

    undoTarget(playerId: string): GameAction | undefined {
        return latestPlayerUndoTarget(this.played, playerId)
    }

    undo(target: GameAction, kind: ReplayCaptureKind = 'undo'): TakenBack {
        const back = takeBack(this, target)
        this.state = back.state
        this.played = [...back.retained, ...back.redone]
        this.lists.rolledBack(this.game, back, target, kind)
        return back
    }

    submit(action: GameAction, context?: ActionReplayContext): readonly GameAction[] {
        const { game, state } = this
        const result = engine.executeCanonicalAction({ game, state, action })
        this.state = result.updatedState
        this.played.push(...result.processedActions)
        this.lists.added(result.processedActions, this.state, context)
        return result.processedActions
    }

    send(
        input: Record<string, unknown> & Pick<GameAction, 'id' | 'type' | 'playerId'>
    ): readonly GameAction[] {
        return this.submit({ gameId: this.game.id, source: ActionSource.User, ...input })
    }

    redo(playerId: string): readonly GameAction[] {
        return this.playNext(playerId, 'redo', 'redo')
    }

    replayNext(playerId: string): readonly GameAction[] {
        return this.playNext(playerId, 'replay', 'replayStep')
    }

    private playNext(
        playerId: string,
        list: 'redo' | 'replay',
        kind: ActionReplayContext['kind']
    ): readonly GameAction[] {
        const next = this.listsOf(playerId)?.[list]?.remaining.at(0)
        assertExists(next, `Seat ${playerId} has an Action to ${list}`)
        return this.submit(submittedAgain(next.recorded), {
            kind,
            undoneActionId: next.recorded.id
        })
    }
}

/** A table as it stands, with what was played from `since` on to take back. */
export function reversible({ game, state, processed }: Table, since = 0): ReversibleTable {
    return new ReversibleTable({ game, state, played: processed.slice(since) })
}
