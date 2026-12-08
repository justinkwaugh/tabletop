import { describe, expect, it } from 'vitest'
import {
    MAX_REPLAY_ENTRIES,
    type PlayerReplay,
    type PlayerReplayBranch,
    type PlayerReplayEntry
} from '../model/playerReplay.js'
import { RedactedActionType } from '../visibility/actionProjector.js'
import { ActionSource, type GameAction } from './gameAction.js'
import {
    applyReplayActionEffect,
    editReplay,
    isReplayExpired,
    mergeReplayOnUndo,
    promoteRedo,
    remapReplayAnchor,
    REPLAY_EXPIRY_ACTIONS,
    REPLAY_EXPIRY_MS,
    replayActionEffect,
    replayExpiry,
    replayHolding,
    replayWithinByteLimit,
    undoneRedoRun,
    undoneReplayEntries
} from './playerReplayTransitions.js'

function user(id: string, playerId: string, extra: Partial<GameAction> = {}): GameAction {
    return { id, gameId: 'game', source: ActionSource.User, type: 'move', playerId, ...extra }
}

function system(id: string, extra: Partial<GameAction> = {}): GameAction {
    return { id, gameId: 'game', source: ActionSource.System, type: 'advance', ...extra }
}

function entry(id: string, machineState?: string, playerId = 'a'): PlayerReplayEntry {
    const made: PlayerReplayEntry = { recorded: user(id, playerId) }
    if (machineState !== undefined) made.machineState = machineState
    return made
}

function branch(entries: PlayerReplayEntry[], anchorActionIndex: number): PlayerReplayBranch {
    return { remaining: entries, anchorActionIndex }
}

function ids(target: PlayerReplayBranch | undefined): string[] | undefined {
    return target?.remaining.map((item) => item.recorded.id)
}

const noneReapplied: ReadonlySet<string> = new Set()

describe('undoneRedoRun', () => {
    const runIds = (undone: GameAction[], reappliedIds = noneReapplied) => {
        const run = undoneRedoRun({ undone, reappliedIds })
        return { ids: run.entries.map((item) => item.recorded.id), cutShort: run.cutShort }
    }

    it('keeps every seat’s moves in the order they were played', () => {
        const run = undoneRedoRun({
            undone: [
                user('a1', 'a', { undoPatch: [], forwardPatch: [] }),
                system('s1'),
                user('b1', 'b'),
                user('a2', 'a'),
                user('c1', 'c', { outOfTurn: true })
            ],
            reappliedIds: new Set(['c1']),
            machineStates: new Map([
                ['a1', 'stock'],
                ['b1', 'stock']
            ])
        })

        expect(run).toEqual({
            entries: [
                { recorded: user('a1', 'a'), machineState: 'stock' },
                { recorded: user('b1', 'b'), machineState: 'stock' },
                { recorded: user('a2', 'a') }
            ],
            cutShort: false
        })
    })

    it('stops before a move that cannot be played again', () => {
        const instructed = system('s1', { playerId: 'b', instructedBy: 'stock' })
        const redacted = { ...user('b1', 'b'), type: RedactedActionType }

        expect(runIds([user('a1', 'a'), instructed, user('a2', 'a')])).toEqual({
            ids: ['a1'],
            cutShort: true
        })
        expect(runIds([redacted, user('a1', 'a')])).toEqual({ ids: [], cutShort: true })
    })

    it('runs past such a move when the Undo put it back', () => {
        const instructed = system('s1', { playerId: 'b', instructedBy: 'stock' })

        expect(runIds([user('a1', 'a'), instructed, user('a2', 'a')], new Set(['s1']))).toEqual({
            ids: ['a1', 'a2'],
            cutShort: false
        })
    })

    it('stops at a reveal, which ends a Redo', () => {
        expect(
            runIds([user('a1', 'a'), system('s1', { revealsInfo: true }), user('b1', 'b')])
        ).toEqual({ ids: ['a1'], cutShort: true })
        expect(runIds([user('a1', 'a', { revealsInfo: true }), user('b1', 'b')])).toEqual({
            ids: ['a1'],
            cutShort: true
        })
    })
})

describe('undoneReplayEntries', () => {
    it('captures the player’s own User actions for a linear Redo', () => {
        const undone = [
            user('a1', 'a', { undoPatch: [], forwardPatch: [] }),
            system('s1'),
            user('a2', 'a')
        ]
        const capture = undoneReplayEntries({
            kind: 'undo',
            undone,
            reappliedIds: noneReapplied,
            machineStates: new Map([
                ['a1', 'track'],
                ['a2', 'trains']
            ])
        })

        expect(capture.mode).toBe('redo')
        expect([...capture.entriesByPlayer.keys()]).toEqual(['a'])
        expect(capture.entriesByPlayer.get('a')).toEqual([
            { recorded: user('a1', 'a'), machineState: 'track' },
            { recorded: user('a2', 'a'), machineState: 'trains' }
        ])
    })

    it('leaves out actions the undo applied again', () => {
        const capture = undoneReplayEntries({
            kind: 'undo',
            undone: [user('a1', 'a'), user('b1', 'b', { outOfTurn: true })],
            reappliedIds: new Set(['b1'])
        })

        expect([...capture.entriesByPlayer.keys()]).toEqual(['a'])
    })

    it('captures nothing for a single player whose undone turn held an Instructed Action', () => {
        const capture = undoneReplayEntries({
            kind: 'undo',
            undone: [user('a1', 'a'), system('s1', { playerId: 'a', instructedBy: 'stock' })],
            reappliedIds: noneReapplied
        })

        expect(capture.entriesByPlayer.size).toBe(0)
    })

    it('captures nothing for a single player when one of their actions is redacted', () => {
        const capture = undoneReplayEntries({
            kind: 'undo',
            undone: [user('a1', 'a'), user('a2', 'a')],
            reappliedIds: noneReapplied,
            project: (action) =>
                action.id === 'a2' ? { ...action, type: RedactedActionType } : action
        })

        expect(capture.entriesByPlayer.size).toBe(0)
    })

    it('stores the projected action, never the canonical one', () => {
        const capture = undoneReplayEntries({
            kind: 'undoVote',
            undone: [user('a1', 'a')],
            reappliedIds: noneReapplied,
            project: (action) => ({ ...action, type: 'projected' })
        })

        expect(capture.entriesByPlayer.get('a')?.[0].recorded.type).toBe('projected')
    })

    it('captures every rolled-back player of an Undo Vote for Replay', () => {
        const capture = undoneReplayEntries({
            kind: 'undoVote',
            undone: [
                user('a1', 'a'),
                system('s1'),
                user('b1', 'b'),
                system('s2', { playerId: 'b', instructedBy: 'stock' }),
                user('c1', 'c'),
                user('b2', 'b')
            ],
            reappliedIds: noneReapplied
        })

        expect(capture.mode).toBe('replay')
        expect(ids(branch(capture.entriesByPlayer.get('a') ?? [], 0))).toEqual(['a1'])
        expect(ids(branch(capture.entriesByPlayer.get('b') ?? [], 0))).toEqual(['b1', 'b2'])
        expect(ids(branch(capture.entriesByPlayer.get('c') ?? [], 0))).toEqual(['c1'])
    })

    it('treats an admin Undo of one player as Redo and of several as Replay', () => {
        const one = undoneReplayEntries({
            kind: 'adminUndo',
            undone: [user('a1', 'a'), user('a2', 'a')],
            reappliedIds: noneReapplied
        })
        const several = undoneReplayEntries({
            kind: 'adminUndo',
            undone: [user('a1', 'a'), user('b1', 'b')],
            reappliedIds: noneReapplied
        })

        expect(one.mode).toBe('redo')
        expect(several.mode).toBe('replay')
    })
})

describe('mergeReplayOnUndo', () => {
    it('starts a Redo anchored where the undo left the history', () => {
        const merged = mergeReplayOnUndo(undefined, {
            mode: 'redo',
            newlyUndone: [entry('a2')],
            firstRemovedIndex: 8,
            postUndoIndex: 8
        })

        expect(merged).toEqual({ redo: branch([entry('a2')], 8) })
    })

    it('anchors past declarations the undo applied again', () => {
        const merged = mergeReplayOnUndo(undefined, {
            mode: 'redo',
            newlyUndone: [entry('a2')],
            firstRemovedIndex: 8,
            postUndoIndex: 9
        })

        expect(merged?.redo?.anchorActionIndex).toBe(9)
    })

    it('chains a further undo in front of a standing Redo', () => {
        const merged = mergeReplayOnUndo(
            { redo: branch([entry('a3')], 10) },
            { mode: 'redo', newlyUndone: [entry('a2')], firstRemovedIndex: 8, postUndoIndex: 8 }
        )

        expect(ids(merged?.redo)).toEqual(['a2', 'a3'])
        expect(merged?.redo?.anchorActionIndex).toBe(8)
    })

    it('keeps a queue dormant behind a new Redo while the undo stays above its anchor', () => {
        const queue = branch([entry('b2')], 40)
        const merged = mergeReplayOnUndo(
            { replay: queue },
            { mode: 'redo', newlyUndone: [entry('b1')], firstRemovedIndex: 40, postUndoIndex: 40 }
        )

        expect(merged).toEqual({ redo: branch([entry('b1')], 40), replay: queue })
    })

    it('restarts a queue behind the new Redo when the player’s own undo goes below its anchor', () => {
        const merged = mergeReplayOnUndo(
            { replay: branch([entry('b2')], 40) },
            { mode: 'redo', newlyUndone: [entry('a1')], firstRemovedIndex: 30, postUndoIndex: 30 }
        )

        expect(merged).toEqual({
            redo: branch([entry('a1')], 30),
            replay: branch([entry('b2')], 30)
        })
    })

    it('ends an uninvolved player’s Redo below the rollback, and restarts their queue from it', () => {
        const holding: PlayerReplay = {
            redo: branch([entry('a3')], 50),
            replay: branch([entry('a9')], 40)
        }
        const uninvolved = { mode: 'replay' as const, newlyUndone: [] }

        expect(
            mergeReplayOnUndo(holding, { ...uninvolved, firstRemovedIndex: 50, postUndoIndex: 50 })
        ).toEqual(holding)
        expect(
            mergeReplayOnUndo(holding, { ...uninvolved, firstRemovedIndex: 45, postUndoIndex: 45 })
        ).toEqual({ replay: holding.replay })
        expect(
            mergeReplayOnUndo(holding, { ...uninvolved, firstRemovedIndex: 38, postUndoIndex: 39 })
        ).toEqual({ replay: branch([entry('a9')], 39) })
    })

    it('gives every rolled-back player of a vote their own queue', () => {
        const rollback = { mode: 'replay' as const, firstRemovedIndex: 20, postUndoIndex: 20 }
        const byPlayer = new Map([
            ['a', [entry('a1', 'track', 'a')]],
            ['b', [entry('b1', 'track', 'b'), entry('b2', 'trains', 'b')]],
            ['c', [entry('c1', 'track', 'c')]]
        ])

        for (const [playerId, newlyUndone] of byPlayer) {
            const merged = mergeReplayOnUndo(undefined, { ...rollback, newlyUndone })
            expect(merged?.redo).toBeUndefined()
            expect(merged?.replay?.anchorActionIndex).toBe(20)
            expect(
                merged?.replay?.remaining.every((item) => item.recorded.playerId === playerId)
            ).toBe(true)
            expect(merged?.replay?.remaining).toHaveLength(newlyUndone.length)
        }
    })

    it('folds a standing Redo into the queue a vote creates', () => {
        const merged = mergeReplayOnUndo(
            { redo: branch([entry('a5')], 50) },
            {
                mode: 'replay',
                newlyUndone: [entry('a3'), entry('a4')],
                firstRemovedIndex: 30,
                postUndoIndex: 30
            }
        )

        expect(merged?.redo).toBeUndefined()
        expect(ids(merged?.replay)).toEqual(['a3', 'a4', 'a5'])
    })

    it('keeps the unreached tail of a queue a later vote rolls back above', () => {
        const merged = mergeReplayOnUndo(
            {
                replay: branch(
                    [entry('q1', 'track'), entry('q2', 'trains'), entry('q3', 'buy')],
                    40
                )
            },
            {
                mode: 'replay',
                newlyUndone: [entry('x1', 'track'), entry('x2', 'trains')],
                firstRemovedIndex: 42,
                postUndoIndex: 42
            }
        )

        expect(ids(merged?.replay)).toEqual(['x1', 'x2', 'q3'])
        expect(merged?.replay?.anchorActionIndex).toBe(42)
    })

    it('keeps a whole earlier queue only when the vote returns to its anchor', () => {
        const queue = { replay: branch([entry('q1', 'buy')], 40) }
        const newlyUndone = [entry('x1', 'track')]

        const atAnchor = mergeReplayOnUndo(queue, {
            mode: 'replay',
            newlyUndone,
            firstRemovedIndex: 40,
            postUndoIndex: 40
        })
        const aboveAnchor = mergeReplayOnUndo(queue, {
            mode: 'replay',
            newlyUndone,
            firstRemovedIndex: 44,
            postUndoIndex: 44
        })

        expect(ids(atAnchor?.replay)).toEqual(['x1', 'q1'])
        expect(ids(aboveAnchor?.replay)).toEqual(['x1'])
    })

    it('puts a vote’s moves in front of a queue it rolls back below', () => {
        const merged = mergeReplayOnUndo(
            { replay: branch([entry('q1', 'track'), entry('q2', 'trains')], 40) },
            {
                mode: 'replay',
                newlyUndone: [entry('x1', 'track')],
                firstRemovedIndex: 30,
                postUndoIndex: 30
            }
        )

        expect(ids(merged?.replay)).toEqual(['x1', 'q1', 'q2'])
        expect(merged?.replay?.anchorActionIndex).toBe(30)
    })

    it('caps a list at the entry limit, keeping its head', () => {
        const many = Array.from({ length: MAX_REPLAY_ENTRIES + 5 }, (_, n) => entry(`a${n}`))
        const merged = mergeReplayOnUndo(undefined, {
            mode: 'replay',
            newlyUndone: many,
            firstRemovedIndex: 0,
            postUndoIndex: 0
        })

        expect(merged?.replay?.remaining).toHaveLength(MAX_REPLAY_ENTRIES)
        expect(merged?.replay?.remaining[0].recorded.id).toBe('a0')
    })
})

describe('remapReplayAnchor', () => {
    const anchor = { anchorActionIndex: 6 }

    it('leaves an anchor at or below the replaced declaration alone', () => {
        expect(remapReplayAnchor(anchor, { firstRemovedIndex: 6, removedCount: 2 })).toBe(anchor)
    })

    it('moves an anchor above the declaration down by the run that was removed', () => {
        expect(remapReplayAnchor(anchor, { firstRemovedIndex: 3, removedCount: 2 })).toEqual({
            anchorActionIndex: 4
        })
    })

    it('keeps whatever else the anchored thing holds', () => {
        const queue = branch([entry('q1')], 6)

        expect(remapReplayAnchor(queue, { firstRemovedIndex: 3, removedCount: 1 })).toEqual({
            ...queue,
            anchorActionIndex: 5
        })
    })
})

describe('replayActionEffect', () => {
    const redoOnly = { hasRedo: true, hasReplay: false }
    const replayOnly = { hasRedo: false, hasReplay: true }
    const both = { hasRedo: true, hasReplay: true }

    it('does nothing for a player who holds no list', () => {
        const effect = replayActionEffect(
            { hasRedo: false, hasReplay: false },
            { playerId: 'a', actions: [system('s1', { playerId: 'a', instructedBy: 'stock' })] }
        )

        expect(effect).toEqual({ kind: 'none' })
    })

    it('ends only the Redo on the player’s own Instructed Action, whoever acted', () => {
        const actions = [user('b1', 'b'), system('s1', { playerId: 'a', instructedBy: 'stock' })]

        expect(replayActionEffect(redoOnly, { playerId: 'a', actions })).toEqual({
            kind: 'endRedo'
        })
        expect(replayActionEffect(both, { playerId: 'a', actions })).toEqual({ kind: 'endRedo' })
        expect(replayActionEffect(replayOnly, { playerId: 'a', actions })).toEqual({
            kind: 'none'
        })
    })

    it('consumes a replay step whose cascade plays the player’s own instruction', () => {
        const actions = [user('a9', 'a'), system('s1', { playerId: 'a', instructedBy: 'run' })]

        expect(
            replayActionEffect(replayOnly, {
                playerId: 'a',
                actions,
                context: { kind: 'replayStep', undoneActionId: 'q1' }
            })
        ).toEqual({ kind: 'consumeReplay', undoneActionId: 'q1' })
    })

    it('ends a Redo on any reveal, even from an otherwise exempt action', () => {
        const exemptReveal = [user('b1', 'b', { simultaneousGroupId: 'g', revealsInfo: true })]

        expect(
            replayActionEffect(
                { ...redoOnly, redoGroupId: 'g' },
                { playerId: 'a', actions: exemptReveal }
            )
        ).toEqual({ kind: 'endRedo' })
        expect(
            replayActionEffect(redoOnly, {
                playerId: 'a',
                actions: [user('a9', 'a', { revealsInfo: true })],
                context: { kind: 'redo', undoneActionId: 'a2' }
            })
        ).toEqual({ kind: 'endRedo' })
    })

    it('ends a Redo on another player’s action unless it is exempt', () => {
        const other = { playerId: 'a', actions: [user('b1', 'b')] }
        const sameGroup = {
            playerId: 'a',
            actions: [user('b1', 'b', { simultaneousGroupId: 'g' })]
        }
        const standingDeclaration = {
            playerId: 'a',
            actions: [user('b1', 'b', { outOfTurn: true })]
        }

        expect(replayActionEffect(redoOnly, other)).toEqual({ kind: 'endRedo' })
        expect(replayActionEffect({ ...redoOnly, redoGroupId: 'g' }, sameGroup)).toEqual({
            kind: 'none'
        })
        expect(replayActionEffect(redoOnly, sameGroup)).toEqual({ kind: 'endRedo' })
        expect(replayActionEffect(redoOnly, standingDeclaration)).toEqual({ kind: 'none' })
    })

    it('consumes the Redo head on a redo and promotes on any other own action', () => {
        const actions = [user('a9', 'a'), system('s1')]

        expect(
            replayActionEffect(redoOnly, {
                playerId: 'a',
                actions,
                context: { kind: 'redo', undoneActionId: 'a2' }
            })
        ).toEqual({ kind: 'consumeRedo', undoneActionId: 'a2' })
        expect(replayActionEffect(both, { playerId: 'a', actions })).toEqual({
            kind: 'promoteRedo'
        })
        expect(
            replayActionEffect(both, {
                playerId: 'a',
                actions,
                context: { kind: 'replayStep', undoneActionId: 'q1' }
            })
        ).toEqual({ kind: 'promoteRedo', replayStepId: 'q1' })
    })

    it('leaves a queue alone except on its owner’s replay step', () => {
        const own = [user('a9', 'a')]

        expect(
            replayActionEffect(replayOnly, { playerId: 'a', actions: [user('b1', 'b')] })
        ).toEqual({ kind: 'none' })
        expect(
            replayActionEffect(replayOnly, {
                playerId: 'a',
                actions: [user('b1', 'b', { revealsInfo: true })]
            })
        ).toEqual({ kind: 'none' })
        expect(replayActionEffect(replayOnly, { playerId: 'a', actions: own })).toEqual({
            kind: 'none'
        })
        expect(
            replayActionEffect(replayOnly, {
                playerId: 'a',
                actions: own,
                context: { kind: 'replayStep', undoneActionId: 'q1' }
            })
        ).toEqual({ kind: 'consumeReplay', undoneActionId: 'q1' })
    })
})

describe('replayHolding', () => {
    it('reports the lists held and the Redo head’s simultaneous group', () => {
        const head: PlayerReplayEntry = { recorded: user('a1', 'a', { simultaneousGroupId: 'g' }) }

        expect(replayHolding(undefined)).toEqual({ hasRedo: false, hasReplay: false })
        expect(
            replayHolding({ redo: branch([head], 4), replay: branch([entry('q1')], 2) })
        ).toEqual({ hasRedo: true, hasReplay: true, redoGroupId: 'g' })
    })
})

describe('applyReplayActionEffect', () => {
    const after = { actionCount: 12 }

    it('consumes the Redo head and moves the anchor past the redone run', () => {
        const next = applyReplayActionEffect(
            { redo: branch([entry('a2'), entry('a3')], 8) },
            { kind: 'consumeRedo', undoneActionId: 'a2' },
            after
        )

        expect(next).toEqual({ redo: branch([entry('a3')], 12) })
    })

    it('returns to a dormant queue once the Redo is used up', () => {
        const queue = branch([entry('b2')], 40)
        const next = applyReplayActionEffect(
            { redo: branch([entry('b1')], 40), replay: queue },
            { kind: 'consumeRedo', undoneActionId: 'b1' },
            after
        )

        expect(next).toEqual({ replay: queue })
    })

    it('treats a redo that does not name the head as a divergent move', () => {
        const next = applyReplayActionEffect(
            { redo: branch([entry('a2', 'track'), entry('a3', 'trains')], 8) },
            { kind: 'consumeRedo', undoneActionId: 'stale' },
            after
        )

        expect(next?.redo).toBeUndefined()
        expect(ids(next?.replay)).toEqual(['a2', 'a3'])
    })

    it('ends a Redo and keeps the queue', () => {
        const queue = branch([entry('q1')], 2)

        expect(
            applyReplayActionEffect(
                { redo: branch([entry('a2')], 8), replay: queue },
                { kind: 'endRedo' },
                after
            )
        ).toEqual({ replay: queue })
        expect(
            applyReplayActionEffect({ redo: branch([entry('a2')], 8) }, { kind: 'endRedo' }, after)
        ).toBeUndefined()
    })

    it('cuts a queue past the replayed step and ends it with the last one', () => {
        const queue = { replay: branch([entry('q1'), entry('q2'), entry('q3')], 2) }

        expect(
            ids(
                applyReplayActionEffect(
                    queue,
                    { kind: 'consumeReplay', undoneActionId: 'q2' },
                    after
                )?.replay
            )
        ).toEqual(['q3'])
        expect(
            applyReplayActionEffect(queue, { kind: 'consumeReplay', undoneActionId: 'q3' }, after)
        ).toBeUndefined()
        expect(
            applyReplayActionEffect(queue, { kind: 'consumeReplay', undoneActionId: 'gone' }, after)
        ).toEqual(queue)
    })

    it('promotes then cuts when a replay step arrives while a Redo stands', () => {
        const next = applyReplayActionEffect(
            { redo: branch([entry('a2', 'track'), entry('a3', 'trains')], 8) },
            { kind: 'promoteRedo', replayStepId: 'a2' },
            after
        )

        expect(ids(next?.replay)).toEqual(['a3'])
    })
})

describe('promoteRedo', () => {
    it('turns a Redo of several moves into a queue at the same anchor', () => {
        const promoted = promoteRedo(branch([entry('a2'), entry('a3')], 8), undefined)

        expect(promoted).toEqual(branch([entry('a2'), entry('a3')], 8))
    })

    it('does not start a queue from a single undone move', () => {
        expect(promoteRedo(branch([entry('a2', 'track')], 8), undefined)).toBeUndefined()
    })

    it('puts a single undone move in front of a queue that continues from the same history', () => {
        const queue = branch([entry('b2', 'trains')], 40)

        expect(ids(promoteRedo(branch([entry('b1', 'track')], 40), queue))).toEqual(['b1', 'b2'])
        expect(promoteRedo(branch([entry('b1', 'track')], 44), queue)).toBe(queue)
        expect(promoteRedo(branch([entry('b1', 'trains')], 40), queue)).toBe(queue)
        expect(promoteRedo(branch([entry('b1')], 40), queue)).toBe(queue)
    })

    it('follows a Redo of several moves with the unreached tail of the queue', () => {
        const queue = branch([entry('q1', 'track'), entry('q2', 'trains'), entry('q3', 'buy')], 40)
        const promoted = promoteRedo(
            branch([entry('x1', 'track'), entry('x2', 'trains')], 42),
            queue
        )

        expect(ids(promoted)).toEqual(['x1', 'x2', 'q3'])
        expect(promoted?.anchorActionIndex).toBe(42)
    })
})

describe('a queue behind a Redo', () => {
    it('replays b1, undoes it, redoes it, and still holds b2', () => {
        const start: PlayerReplay = {
            replay: branch([entry('b1', 'track'), entry('b2', 'track')], 40)
        }

        const replayed = applyReplayActionEffect(
            start,
            { kind: 'consumeReplay', undoneActionId: 'b1' },
            { actionCount: 42 }
        )
        const undone = mergeReplayOnUndo(replayed, {
            mode: 'redo',
            newlyUndone: [entry('b1-again', 'track')],
            firstRemovedIndex: 40,
            postUndoIndex: 40
        })
        const redone = applyReplayActionEffect(
            undone ?? {},
            { kind: 'consumeRedo', undoneActionId: 'b1-again' },
            { actionCount: 42 }
        )

        expect(ids(undone?.redo)).toEqual(['b1-again'])
        expect(ids(undone?.replay)).toEqual(['b2'])
        expect(redone).toEqual({ replay: branch([entry('b2', 'track')], 40) })
    })
})

describe('editReplay', () => {
    const queue = branch([entry('q1'), entry('q2'), entry('q3')], 2)

    it('removes one entry from the queue', () => {
        expect(
            ids(editReplay({ replay: queue }, { kind: 'dismiss', actionId: 'q2' })?.replay)
        ).toEqual(['q1', 'q3'])
    })

    it('drops the entries before the trim index first', () => {
        expect(
            ids(
                editReplay(
                    { replay: queue },
                    { kind: 'dismiss', actionId: 'q2', trimBeforeIndex: 1 }
                )?.replay
            )
        ).toEqual(['q3'])
    })

    it('ends the queue with its last entry and keeps a Redo', () => {
        const redo = branch([entry('a2')], 8)

        expect(
            editReplay({ replay: branch([entry('q1')], 2) }, { kind: 'dismiss', actionId: 'q1' })
        ).toBeUndefined()
        expect(
            editReplay(
                { redo, replay: branch([entry('q1')], 2) },
                { kind: 'dismiss', actionId: 'q1' }
            )
        ).toEqual({
            redo
        })
    })

    it('turns a Redo into a queue without the step that was skipped', () => {
        const redo = branch([entry('a1'), entry('a2'), entry('a3')], 8)

        expect(editReplay({ redo }, { kind: 'dismiss', actionId: 'a1' })).toEqual({
            replay: branch([entry('a2'), entry('a3')], 8)
        })
        expect(editReplay({ redo }, { kind: 'dismiss', actionId: 'a2' })).toEqual({
            replay: branch([entry('a1'), entry('a3')], 8)
        })
    })

    it('keeps the last step of a Redo as a queue of one', () => {
        const redo = branch([entry('a1'), entry('a2')], 8)

        expect(editReplay({ redo }, { kind: 'dismiss', actionId: 'a1' })).toEqual({
            replay: branch([entry('a2')], 8)
        })
    })

    it('ends a Redo of one step that is skipped, and keeps the queue behind it', () => {
        const redo = branch([entry('a1')], 8)

        expect(editReplay({ redo }, { kind: 'dismiss', actionId: 'a1' })).toBeUndefined()
        expect(editReplay({ redo, replay: queue }, { kind: 'dismiss', actionId: 'a1' })).toEqual({
            replay: queue
        })
    })

    it('puts the queue behind a Redo after the steps the Redo leaves', () => {
        const redo = branch([entry('a1', 'stock'), entry('a2', 'stock')], 2)

        expect(
            ids(editReplay({ redo, replay: queue }, { kind: 'dismiss', actionId: 'a1' })?.replay)
        ).toEqual(['a2', 'q1', 'q2', 'q3'])
    })

    it('keeps a Redo whose head stays, whatever the edit trims from the queue behind it', () => {
        const redo = branch([entry('a1'), entry('a2')], 8)

        expect(
            editReplay(
                { redo, replay: queue },
                { kind: 'dismiss', actionId: 'q2', trimBeforeIndex: 1 }
            )
        ).toEqual({ redo, replay: branch([entry('q3')], queue.anchorActionIndex) })
        expect(
            editReplay({ redo }, { kind: 'dismiss', actionId: 'a2', trimBeforeIndex: 1 })
        ).toEqual({ replay: branch([entry('a1')], 8) })
    })

    it('clears the queue and keeps a Redo', () => {
        const redo = branch([entry('a2')], 8)

        expect(editReplay({ replay: queue }, { kind: 'clear' })).toBeUndefined()
        expect(editReplay({ redo, replay: queue }, { kind: 'clear' })).toEqual({ redo })
    })
})

describe('expiry', () => {
    const now = new Date('2026-12-07T00:00:00Z')

    it('expires after the action horizon or the wall-clock horizon', () => {
        const expiry = replayExpiry(100, now)

        expect(isReplayExpired(expiry, 100 + REPLAY_EXPIRY_ACTIONS, now)).toBe(false)
        expect(isReplayExpired(expiry, 101 + REPLAY_EXPIRY_ACTIONS, now)).toBe(true)
        expect(isReplayExpired(expiry, 100, new Date(now.getTime() + REPLAY_EXPIRY_MS))).toBe(false)
        expect(isReplayExpired(expiry, 100, new Date(now.getTime() + REPLAY_EXPIRY_MS + 1))).toBe(
            true
        )
    })
})

describe('replayWithinByteLimit', () => {
    it('keeps the head entries that fit, Redo first', () => {
        const entrySize = new TextEncoder().encode(JSON.stringify(entry('a1'))).length
        const replay: PlayerReplay = {
            redo: branch([entry('a1'), entry('a2')], 8),
            replay: branch([entry('q1'), entry('q2')], 2)
        }

        const fitted = replayWithinByteLimit(replay, entrySize * 3)

        expect(ids(fitted?.redo)).toEqual(['a1', 'a2'])
        expect(ids(fitted?.replay)).toEqual(['q1'])
        expect(replayWithinByteLimit(replay, entrySize - 1)).toBeUndefined()
        expect(replayWithinByteLimit(replay)).toEqual(replay)
    })
})
