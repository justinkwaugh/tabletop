import { describe, expect, it } from 'vitest'
import {
    ActionSource,
    REPLAY_EXPIRY_ACTIONS,
    type GameAction,
    type PlayerReplayEntry,
    type UndoneReplayCapture
} from '@tabletop/common'
import type {
    GameReplayMetadata,
    StoredPlayerReplay,
    StoredReplayHolder
} from '../persistence/model/storedReplay.js'
import {
    replayPlanForActions,
    replayPlanForEdit,
    replayPlanForReplacement,
    replayPlanForUndo
} from './replayLedger.js'

const now = new Date('2026-12-07T00:00:00Z')
const seats = new Map([
    ['a', 'user-a'],
    ['b', 'user-b'],
    ['c', 'user-c']
])

function user(id: string, playerId: string, extra: Partial<GameAction> = {}): GameAction {
    return { id, gameId: 'game', source: ActionSource.User, type: 'move', playerId, ...extra }
}

function entry(id: string, playerId = 'a', machineState?: string): PlayerReplayEntry {
    return machineState === undefined
        ? { recorded: user(id, playerId) }
        : { recorded: user(id, playerId), machineState }
}

function holder(playerId: string, lists: Pick<StoredReplayHolder, 'redo' | 'replay'>) {
    const held: StoredReplayHolder = {
        userId: `user-${playerId}`,
        revision: 4,
        expiresAfterActionCount: 500,
        expiresAt: now.getTime() + 1000
    }
    if (lists.redo) held.redo = lists.redo
    if (lists.replay) held.replay = lists.replay
    return held
}

function metadataOf(holders: Record<string, StoredReplayHolder>): GameReplayMetadata {
    return { epoch: 4, holders }
}

function documentsOf(documents: Record<string, StoredPlayerReplay>) {
    return new Map(Object.entries(documents))
}

const moment = { actionCount: 21, now }
const none: GameReplayMetadata = { epoch: 0, holders: {} }

describe('replayPlanForActions', () => {
    const plain = { seats, gameEnded: false, moment }

    it('plans nothing without holders', () => {
        expect(
            replayPlanForActions({ ...plain, metadata: none, actions: [user('b1', 'b')] })
        ).toBeUndefined()
    })

    it('plans nothing for a queue while others act or its owner plays on', () => {
        const metadata = metadataOf({ a: holder('a', { replay: { anchorActionIndex: 10 } }) })

        expect(
            replayPlanForActions({ ...plain, metadata, actions: [user('b1', 'b')] })
        ).toBeUndefined()
        expect(
            replayPlanForActions({ ...plain, metadata, actions: [user('a9', 'a')] })
        ).toBeUndefined()
    })

    it('plans nothing for a queue when its owner’s instruction plays their turn', () => {
        const metadata = metadataOf({ a: holder('a', { replay: { anchorActionIndex: 10 } }) })
        const instructed: GameAction = {
            id: 's1',
            gameId: 'game',
            source: ActionSource.System,
            type: 'pass',
            playerId: 'a',
            instructedBy: 'stock'
        }

        expect(
            replayPlanForActions({ ...plain, metadata, actions: [user('b1', 'b'), instructed] })
        ).toBeUndefined()
    })

    it('ends a lone Redo on another player’s action without reading it', () => {
        const metadata = metadataOf({ a: holder('a', { redo: { anchorActionIndex: 20 } }) })
        const plan = replayPlanForActions({ ...plain, metadata, actions: [user('b1', 'b')] })
        const change = plan?.finish(new Map())

        expect(plan?.reads).toEqual([])
        expect(change?.metadata).toEqual({ epoch: 5, holders: {} })
        expect(change?.documents).toEqual(new Map([['a', null]]))
        expect(change?.updates).toEqual([
            {
                playerId: 'a',
                userId: 'user-a',
                update: { kind: 'cleared', playerId: 'a', revision: 5 }
            }
        ])
    })

    it('ends a Redo in front of a queue without writing the document', () => {
        const metadata = metadataOf({
            a: holder('a', { redo: { anchorActionIndex: 20 }, replay: { anchorActionIndex: 10 } })
        })
        const plan = replayPlanForActions({ ...plain, metadata, actions: [user('b1', 'b')] })
        const change = plan?.finish(
            documentsOf({ a: { revision: 4, redo: [entry('a5')], replay: [entry('a2')] } })
        )

        expect(plan?.reads).toEqual(['a'])
        expect(change?.documents.size).toBe(0)
        expect(change?.metadata.holders.a).toMatchObject({
            revision: 5,
            replay: { anchorActionIndex: 10 }
        })
        expect(change?.metadata.holders.a.redo).toBeUndefined()
        expect(change?.updates[0].update).toEqual({
            kind: 'replace',
            state: {
                playerId: 'a',
                revision: 5,
                replay: { remaining: [entry('a2')], anchorActionIndex: 10 }
            }
        })
    })

    it('consumes the Redo head and moves the anchor on the holder', () => {
        const metadata = metadataOf({
            a: holder('a', { redo: { anchorActionIndex: 20 } })
        })
        const plan = replayPlanForActions({
            ...plain,
            metadata,
            actions: [user('new', 'a')],
            context: { kind: 'redo', undoneActionId: 'a5' }
        })
        const change = plan?.finish(
            documentsOf({ a: { revision: 4, redo: [entry('a5'), entry('a6')] } })
        )

        expect(plan?.reads).toEqual(['a'])
        expect(change?.documents.get('a')).toEqual({ revision: 5, redo: [entry('a6')] })
        expect(change?.metadata.holders.a.redo).toEqual({ anchorActionIndex: 21 })
        expect(change?.metadata.holders.a.expiresAfterActionCount).toBe(500)
    })

    it('removes every queue when the game ends, a holder expires, or a seat changes user', () => {
        const metadata = metadataOf({
            a: holder('a', { replay: { anchorActionIndex: 10 } }),
            b: holder('b', { replay: { anchorActionIndex: 10 } })
        })
        const ended = replayPlanForActions({
            ...plain,
            metadata,
            gameEnded: true,
            actions: [user('c1', 'c')]
        })
        const expired = replayPlanForActions({
            ...plain,
            metadata,
            actions: [user('c1', 'c')],
            moment: { actionCount: 501, now }
        })
        const handedOver = replayPlanForActions({
            ...plain,
            metadata,
            seats: new Map([...seats, ['b', 'someone-else']]),
            actions: [user('c1', 'c')]
        })

        expect(ended?.reads).toEqual([])
        expect(Object.keys(ended?.finish(new Map())?.metadata.holders ?? { x: 1 })).toEqual([])
        expect(Object.keys(expired?.finish(new Map())?.metadata.holders ?? { x: 1 })).toEqual([])
        expect(Object.keys(handedOver?.finish(new Map())?.metadata.holders ?? {})).toEqual(['a'])
    })
})

describe('replayPlanForUndo', () => {
    const rollback = { firstRemovedIndex: 12, postUndoIndex: 12 }

    function capture(
        mode: UndoneReplayCapture['mode'],
        entries: Record<string, PlayerReplayEntry[]>
    ): UndoneReplayCapture {
        return { mode, entriesByPlayer: new Map(Object.entries(entries)) }
    }

    it('plans nothing when nothing was captured and nobody holds a queue', () => {
        expect(
            replayPlanForUndo({
                metadata: none,
                seats,
                capture: capture('redo', {}),
                rollback,
                moment
            })
        ).toBeUndefined()
    })

    it('starts a Redo for a first undo without reading anything', () => {
        const plan = replayPlanForUndo({
            metadata: none,
            seats,
            capture: capture('redo', { a: [entry('a3')] }),
            rollback,
            moment: { actionCount: 12, now }
        })
        const change = plan?.finish(new Map())

        expect(plan?.reads).toEqual([])
        expect(change?.metadata.epoch).toBe(1)
        expect(change?.metadata.holders.a).toMatchObject({
            userId: 'user-a',
            revision: 1,
            expiresAfterActionCount: 12 + REPLAY_EXPIRY_ACTIONS,
            redo: { anchorActionIndex: 12 }
        })
        expect(change?.documents.get('a')).toEqual({ revision: 1, redo: [entry('a3')] })
    })

    it('reads the document to chain a further undo', () => {
        const metadata = metadataOf({ a: holder('a', { redo: { anchorActionIndex: 14 } }) })
        const plan = replayPlanForUndo({
            metadata,
            seats,
            capture: capture('redo', { a: [entry('a3')] }),
            rollback,
            moment
        })
        const change = plan?.finish(documentsOf({ a: { revision: 4, redo: [entry('a4')] } }))

        expect(plan?.reads).toEqual(['a'])
        expect(change?.documents.get('a')?.redo).toEqual([entry('a3'), entry('a4')])
    })

    it('gives every rolled-back player of a vote a queue and an update to their own user', () => {
        const plan = replayPlanForUndo({
            metadata: none,
            seats,
            capture: capture('replay', {
                a: [entry('a1', 'a')],
                b: [entry('b1', 'b'), entry('b2', 'b')],
                c: [entry('c1', 'c')]
            }),
            rollback,
            moment
        })
        const change = plan?.finish(new Map())

        expect(Object.keys(change?.metadata.holders ?? {})).toEqual(['a', 'b', 'c'])
        expect(change?.metadata.holders.b.replay).toEqual({ anchorActionIndex: 12 })
        expect(change?.updates.map((update) => [update.playerId, update.userId])).toEqual([
            ['a', 'user-a'],
            ['b', 'user-b'],
            ['c', 'user-c']
        ])
        expect(change?.documents.get('b')).toEqual({
            revision: 1,
            replay: [entry('b1', 'b'), entry('b2', 'b')]
        })
    })

    it('decides an uninvolved holder from its anchors alone', () => {
        const metadata = metadataOf({
            a: holder('a', { replay: { anchorActionIndex: 10 } }),
            b: holder('b', { redo: { anchorActionIndex: 15 } })
        })
        const plan = replayPlanForUndo({
            metadata,
            seats,
            capture: capture('replay', {}),
            rollback,
            moment
        })
        const change = plan?.finish(new Map())

        expect(plan?.reads).toEqual([])
        expect(Object.keys(change?.metadata.holders ?? {})).toEqual(['a'])
        expect(change?.documents).toEqual(new Map([['b', null]]))
    })

    it('restarts an uninvolved holder’s queue from a rollback below it, on the holder alone', () => {
        const metadata = metadataOf({
            a: holder('a', { replay: { anchorActionIndex: 15 } })
        })
        const plan = replayPlanForUndo({
            metadata,
            seats,
            capture: capture('redo', { b: [entry('b1', 'b')] }),
            rollback,
            moment
        })
        const change = plan?.finish(new Map())

        expect(plan?.reads).toEqual([])
        expect(change?.metadata.holders.a).toEqual({
            ...metadata.holders.a,
            replay: { anchorActionIndex: 12 }
        })
        expect(change?.documents.has('a')).toBe(false)
        expect(change?.updates.map((update) => update.playerId)).toEqual(['b'])
    })

    it('ends an uninvolved holder’s Redo below the rollback and keeps the queue behind it', () => {
        const metadata = metadataOf({
            a: holder('a', {
                redo: { anchorActionIndex: 18 },
                replay: { anchorActionIndex: 15 }
            })
        })
        const plan = replayPlanForUndo({
            metadata,
            seats,
            capture: capture('replay', {}),
            rollback,
            moment
        })
        const change = plan?.finish(
            documentsOf({ a: { revision: 4, redo: [entry('a5')], replay: [entry('a9')] } })
        )

        expect(plan?.reads).toEqual(['a'])
        expect(change?.metadata.holders.a.redo).toBeUndefined()
        expect(change?.metadata.holders.a.replay).toEqual({ anchorActionIndex: 12 })
        expect(change?.documents.has('a')).toBe(false)
        expect(change?.updates.at(0)?.update).toMatchObject({
            kind: 'replace',
            state: { replay: { remaining: [entry('a9')], anchorActionIndex: 12 } }
        })
    })
})

describe('replayPlanForReplacement', () => {
    const declared = user('n1', 'b', { index: 3, outOfTurn: true })
    const replaced = {
        seats,
        moment,
        gameEnded: false,
        actions: [user('n2', 'b', { outOfTurn: true })],
        replacing: {
            undone: [declared, user('c1', 'c', { index: 4 })],
            redone: [user('c1', 'c', { index: 3 })]
        }
    }

    it('moves an anchor on the holder without a revision or a document write', () => {
        const metadata = metadataOf({
            a: holder('a', { replay: { anchorActionIndex: 6 } })
        })
        const plan = replayPlanForReplacement({ ...replaced, metadata })
        const change = plan?.finish(new Map())

        expect(plan?.reads).toEqual([])
        expect(change?.metadata.epoch).toBe(4)
        expect(change?.metadata.holders.a).toMatchObject({
            revision: 4,
            replay: { anchorActionIndex: 5 }
        })
        expect(change?.documents.size).toBe(0)
        expect(change?.updates).toEqual([])
    })

    it('plans nothing when every anchor is at or below the replacement', () => {
        const metadata = metadataOf({ a: holder('a', { replay: { anchorActionIndex: 3 } }) })

        expect(replayPlanForReplacement({ ...replaced, metadata })).toBeUndefined()
    })

    it('moves one Player’s anchor and ends another’s Redo in the same change', () => {
        const metadata = metadataOf({
            a: holder('a', { replay: { anchorActionIndex: 6 } }),
            c: holder('c', { redo: { anchorActionIndex: 6 } })
        })
        const actions = [...replaced.actions, user('s1', 'a')]
        const change = replayPlanForReplacement({ ...replaced, actions, metadata })?.finish(
            new Map()
        )

        expect(change?.metadata.epoch).toBe(5)
        expect(change?.metadata.holders).toMatchObject({
            a: { revision: 4, replay: { anchorActionIndex: 5 } }
        })
        expect(change?.metadata.holders.c).toBeUndefined()
        expect(change?.updates.map(({ playerId }) => playerId)).toEqual(['c'])
    })
})

describe('replayPlanForEdit', () => {
    const metadata = metadataOf({ a: holder('a', { replay: { anchorActionIndex: 10 } }) })
    const documents = documentsOf({ a: { revision: 4, replay: [entry('q1'), entry('q2')] } })
    const edit = { metadata, seats, playerId: 'a', userId: 'user-a', now }

    it('dismisses one entry at the expected revision', () => {
        const result = replayPlanForEdit({
            ...edit,
            expectedRevision: 4,
            edit: { kind: 'dismiss', actionId: 'q1' }
        }).finish(documents)

        expect(result.conflict).toBe(false)
        expect(result.change?.documents.get('a')).toEqual({ revision: 5, replay: [entry('q2')] })
        expect(result.replayUpdate).toMatchObject({ kind: 'replace', state: { revision: 5 } })
    })

    it('clears the queue', () => {
        const result = replayPlanForEdit({
            ...edit,
            expectedRevision: 4,
            edit: { kind: 'clear' }
        }).finish(documents)

        expect(result.change?.metadata.holders).toEqual({})
        expect(result.replayUpdate).toEqual({ kind: 'cleared', playerId: 'a', revision: 5 })
    })

    it('answers a stale revision with the current queue and changes nothing', () => {
        const result = replayPlanForEdit({
            ...edit,
            expectedRevision: 3,
            edit: { kind: 'clear' }
        }).finish(documents)

        expect(result).toMatchObject({
            change: undefined,
            conflict: true,
            replayUpdate: { kind: 'replace', state: { revision: 4 } }
        })
    })

    it('refuses a user who does not own the queue', () => {
        const plan = replayPlanForEdit({
            ...edit,
            userId: 'user-b',
            expectedRevision: 4,
            edit: { kind: 'clear' }
        })

        expect(plan.reads).toEqual([])
        expect(plan.finish(new Map())).toEqual({
            change: undefined,
            conflict: true,
            replayUpdate: { kind: 'cleared', playerId: 'a', revision: 4 }
        })
    })
})
