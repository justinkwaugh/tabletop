import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    ActionSource,
    GameSyncStatus,
    NotificationCategory,
    Role,
    UserStatus,
    type ActionReplayContext,
    type GameAction,
    PlayerReplayUpdate,
    type PlayerReplayBranch,
    type User
} from '@tabletop/common'
import * as Value from 'typebox/value'
import { SyntheticDefinition as Definition, type PlaceBid } from './tests/syntheticGame.js'
import { createSyntheticHost, syntheticUser } from './tests/syntheticHost.js'
import { userTopic } from '../notifications/topics.js'

afterEach(() => vi.restoreAllMocks())

const admin: User = {
    id: 'admin',
    status: UserStatus.Active,
    roles: [Role.User, Role.Admin],
    externalIds: []
}

function createHost(options?: Parameters<typeof createSyntheticHost>[0]) {
    const host = createSyntheticHost(options)
    const undo = (actionId: string, by: string | User) => host.undo(actionId, by, true)
    const redo = (action: GameAction, undoneActionId: string) =>
        host.apply(action, { kind: 'redo', undoneActionId })
    const replayStep = (action: GameAction, undoneActionId: string) =>
        host.apply(action, { kind: 'replayStep', undoneActionId })
    const bid = (id: string, playerId: string, amount: number): PlaceBid => ({
        id,
        gameId: host.game.id,
        type: 'bid',
        source: ActionSource.User,
        playerId,
        amount,
        index: host.state().actionCount
    })
    const undoByVote = async (targetActionId: string, by: string) => {
        await host.service.openUndoVote({
            definition: Definition,
            gameId: host.game.id,
            targetActionId,
            user: syntheticUser(by)
        })
        const voteId = host.game.vote?.id
        for (const player of host.game.players.filter((seat) => seat.id !== by)) {
            await host.service.approveVote({
                definition: Definition,
                gameId: host.game.id,
                voteId: voteId ?? 'none',
                user: syntheticUser(player.id),
                capturesReplay: true
            })
        }
    }
    const replayNotifications = () =>
        vi
            .mocked(host.notifications.sendNotification)
            .mock.calls.map(([sent]) => sent)
            .filter(({ notification }) => notification.type === NotificationCategory.Replay)
    const sentReplayUpdates = () =>
        replayNotifications().map(({ notification, topics }) => {
            const update: unknown = Reflect.get(notification.data, 'update')
            if (!Value.Check(PlayerReplayUpdate, update)) throw Error('Malformed replay update')
            return { topics, update }
        })
    const load = (by: string | User, hostView = false) =>
        host.service.getGameForUser({
            gameId: host.game.id,
            user: typeof by === 'string' ? syntheticUser(by) : by,
            hostView,
            publishedUiSupportsReplay: async () => true
        })
    const edit = (
        by: string,
        expectedRevision: number,
        change: Parameters<typeof host.service.editPlayerReplay>[0]['edit']
    ) =>
        host.service.editPlayerReplay({
            user: syntheticUser(by),
            gameId: host.game.id,
            expectedRevision,
            edit: change
        })
    return { ...host, undo, redo, replayStep, bid, undoByVote, sentReplayUpdates, load, edit }
}

function ids(branch: PlayerReplayBranch | undefined): string[] | undefined {
    return branch?.remaining.map((entry) => entry.recorded.id)
}

function replaced(update: PlayerReplayUpdate | undefined) {
    if (update?.kind !== 'replace') throw Error(`Expected a replaced queue, got ${update?.kind}`)
    return update.state
}

describe('Redo kept by the host', () => {
    it('captures the undone move for its player and tells only them', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))

        const result = await host.undo('s1', 'p1')

        const state = replaced(result.replayUpdate)
        expect(state).toMatchObject({ playerId: 'p1', revision: 1 })
        expect(state.redo).toMatchObject({ anchorActionIndex: 0 })
        expect(state.redo?.remaining).toEqual([
            {
                recorded: expect.objectContaining({ id: 's1', type: 'step', playerId: 'p1' }),
                machineState: 'playing'
            }
        ])
        expect(state.redo?.remaining[0].recorded.undoPatch).toBeUndefined()
        expect(host.sentReplayUpdates()).toEqual([
            { topics: [userTopic('p1')], update: result.replayUpdate }
        ])
    })

    it('does no replay work for a title whose published UI shows no replay', async () => {
        const host = createSyntheticHost()
        await host.apply(host.step('s1', 'p1'))

        const result = await host.undo('s1', 'p1')
        await host.apply(host.step('s1-again', 'p1'))
        await host.apply(host.step('s2', 'p2'))

        expect(result.replayUpdate).toBeUndefined()
        expect(host.replay.metadata()).toEqual({ epoch: 0, holders: {} })
        expect(host.replay.documents().size).toBe(0)
        expect(host.replay.reads()).toEqual([])
        expect(
            vi
                .mocked(host.notifications.sendNotification)
                .mock.calls.filter(
                    ([{ notification }]) => notification.type === NotificationCategory.Replay
                )
        ).toEqual([])
    })

    it('is used up when the move is redone', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.undo('s1', 'p1')

        const result = await host.redo(host.step('s1-again', 'p1'), 's1')

        expect(result.replayUpdate).toEqual({ kind: 'cleared', playerId: 'p1', revision: 2 })
        expect(host.replay.metadata()).toEqual({ epoch: 2, holders: {} })
        expect(host.replay.documents().size).toBe(0)
    })

    it('keeps the rest of a longer Redo and moves its anchor', async () => {
        const host = createHost()
        await host.apply(host.tally('t1', 'p1'))
        await host.apply(host.step('s1', 'p1'))
        await host.undo('s1', 'p1')
        const second = await host.undo('t1', 'p1')
        expect(ids(replaced(second.replayUpdate).redo)).toEqual(['t1', 's1'])

        const result = await host.redo(host.tally('t1-again', 'p1'), 't1')

        const state = replaced(result.replayUpdate)
        expect(ids(state.redo)).toEqual(['s1'])
        expect(state.redo?.anchorActionIndex).toBe(1)
        expect(state.replay).toBeUndefined()
    })

    it('becomes a Replay queue when its player moves differently', async () => {
        const host = createHost()
        await host.apply(host.tally('t1', 'p1'))
        await host.apply(host.step('s1', 'p1'))
        await host.undo('s1', 'p1')
        await host.undo('t1', 'p1')

        const result = await host.apply(host.tally('other', 'p1', undefined, { board: true }))

        const state = replaced(result.replayUpdate)
        expect(state.redo).toBeUndefined()
        expect(ids(state.replay)).toEqual(['t1', 's1'])
    })

    it('ends when another player moves, without reading the replay document', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.undo('s1', 'p1')
        const readsBefore = host.replay.reads().length

        const result = await host.apply(host.tally('t2', 'p2'))

        expect(result.replayUpdate).toBeUndefined()
        expect(host.replay.reads().length).toBe(readsBefore)
        expect(host.sentReplayUpdates().at(-1)).toEqual({
            topics: [userTopic('p1')],
            update: { kind: 'cleared', playerId: 'p1', revision: 2 }
        })
        expect(host.replay.metadata().holders).toEqual({})
    })

    it('ends when a move reveals information', async () => {
        const host = createHost()
        await host.apply(host.tally('t1', 'p1'))
        await host.apply(host.tally('t1b', 'p1'))
        await host.undo('t1b', 'p1')
        await host.undo('t1', 'p1')

        const result = await host.apply(host.draw('d1', 'p1'))

        expect(result.replayUpdate).toEqual({ kind: 'cleared', playerId: 'p1', revision: 3 })
    })
})

describe('Replay queues after a rollback for several players', () => {
    async function threeSteps() {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.apply(host.step('s3', 'p3'))
        return host
    }

    it('gives every rolled-back player their own queue and nobody else’s', async () => {
        const host = await threeSteps()

        await host.undoByVote('s1', 'p1')

        expect(host.summary()).toEqual([])
        const sent = host.sentReplayUpdates()
        expect(sent.map(({ topics }) => topics)).toEqual([
            [userTopic('p1')],
            [userTopic('p2')],
            [userTopic('p3')]
        ])
        for (const [position, playerId] of ['p1', 'p2', 'p3'].entries()) {
            const state = replaced(sent[position].update)
            expect(state.playerId).toBe(playerId)
            expect(state.redo).toBeUndefined()
            expect(state.replay?.remaining.map((entry) => entry.recorded.playerId)).toEqual([
                playerId
            ])
        }
    })

    it('lets the others replay after one player changes their move', async () => {
        const host = await threeSteps()
        await host.undoByVote('s1', 'p1')
        const readsBefore = host.replay.reads().length

        const changed = await host.apply(host.step('different', 'p1'))
        expect(changed.replayUpdate).toBeUndefined()
        expect(host.replay.reads().length).toBe(readsBefore)

        const second = await host.replayStep(host.step('s2-again', 'p2'), 's2')
        expect(second.replayUpdate).toEqual({ kind: 'cleared', playerId: 'p2', revision: 2 })
        const third = await host.replayStep(host.step('s3-again', 'p3'), 's3')
        expect(third.replayUpdate).toEqual({ kind: 'cleared', playerId: 'p3', revision: 3 })

        expect(Object.keys(host.replay.metadata().holders)).toEqual(['p1'])
        expect(host.summary()).toEqual(['0:different', '1:s2-again', '2:s3-again'])
    })

    it('turns an admin rollback over several players into queues too', async () => {
        const host = await threeSteps()

        const result = await host.undo('s2', admin)

        expect(result.replayUpdate).toBeUndefined()
        expect(Object.keys(host.replay.metadata().holders).sort()).toEqual(['p2', 'p3'])
        expect(host.replay.metadata().holders.p2.replay).toEqual({ anchorActionIndex: 1 })
        expect(host.replay.metadata().holders.p2.redo).toBeUndefined()
    })

    it('ends a Redo when a rollback goes below it for a player it does not involve', async () => {
        const host = await threeSteps()
        await host.undo('s3', 'p3')
        expect(host.replay.metadata().holders.p3.redo).toEqual({ anchorActionIndex: 2 })

        await host.undo('s1', admin)

        expect(Object.keys(host.replay.metadata().holders).sort()).toEqual(['p1', 'p2'])
    })

    it('keeps the others’ queues when one player then undoes further back', async () => {
        const host = await threeSteps()
        await host.apply(host.step('s4', 'p1'))
        await host.apply(host.step('s5', 'p2'))
        await host.undoByVote('s4', 'p1')
        expect(host.replay.metadata().holders.p2.replay).toEqual({ anchorActionIndex: 3 })
        const readsBefore = host.replay.reads().length

        await host.undo('s3', 'p3')

        const { holders } = host.replay.metadata()
        expect(holders.p1.replay).toEqual({ anchorActionIndex: 2 })
        expect(holders.p2.replay).toEqual({ anchorActionIndex: 2 })
        expect(holders.p3.redo).toEqual({ anchorActionIndex: 2 })
        expect(host.replay.reads().length).toBe(readsBefore)

        await host.redo(host.step('s3-again', 'p3'), 's3')
        const first = await host.replayStep(host.step('s4-again', 'p1'), 's4')
        expect(first.replayUpdate).toEqual({ kind: 'cleared', playerId: 'p1', revision: 4 })
        const second = await host.replayStep(host.step('s5-again', 'p2'), 's5')
        expect(second.replayUpdate).toEqual({ kind: 'cleared', playerId: 'p2', revision: 5 })
        expect(host.summary()).toEqual(['0:s1', '1:s2', '2:s3-again', '3:s4-again', '4:s5-again'])
    })
})

describe('Reading and editing a queue', () => {
    async function withQueue() {
        const host = createHost()
        await host.apply(host.tally('t1', 'p1'))
        await host.apply(host.step('s1', 'p1'))
        await host.undo('s1', 'p1')
        await host.undo('t1', 'p1')
        await host.apply(host.tally('other', 'p1', undefined, { board: true }))
        return host
    }

    it('loads a queue for its own player only', async () => {
        const host = await withQueue()

        const own = await host.load('p1')
        expect(own).toMatchObject({ hostReplaySupported: true, replayRevision: 3 })
        expect(ids(own?.replayState?.replay)).toEqual(['t1', 's1'])

        const other = await host.load('p2')
        expect(other).toMatchObject({ hostReplaySupported: true, replayRevision: 3 })
        expect(other).not.toHaveProperty('replayState')

        const unsupported = await host.service.getGameForUser({
            gameId: host.game.id,
            user: syntheticUser('p1')
        })
        for (const outsider of [
            await host.load('stranger'),
            await host.load(admin, true),
            unsupported
        ]) {
            expect(outsider).not.toHaveProperty('hostReplaySupported')
            expect(outsider).not.toHaveProperty('replayState')
            expect(outsider).not.toHaveProperty('replayRevision')
        }
    })

    it('never puts the ledger on a game it returns', async () => {
        const host = await withQueue()

        const loaded = await host.load('p1')

        expect(loaded?.game).not.toHaveProperty('replayHolders')
        expect(loaded?.game).not.toHaveProperty('replayEpoch')
    })

    it('answers a sync check that loads the game from a player who missed an update', async () => {
        const host = await withQueue()
        const { actionChecksum, actionCount } = host.state()
        vi.spyOn(host.store, 'getActionChecksum').mockResolvedValue(actionChecksum)
        const check = (replayRevision: number | undefined, checksum = -1) =>
            host.service.checkSync({
                gameId: host.game.id,
                checksum,
                index: checksum === actionChecksum ? actionCount - 1 : 0,
                replayRevision,
                user: syntheticUser('p1')
            })

        expect(ids(replaced((await check(2)).replayUpdate).replay)).toEqual(['t1', 's1'])
        const readsBefore = host.replay.reads().length
        expect((await check(3)).replayUpdate).toBeUndefined()
        expect((await check(undefined)).replayUpdate).toBeUndefined()
        expect(await check(2, actionChecksum)).toEqual({
            status: GameSyncStatus.InSync,
            actions: [],
            checksum: actionChecksum
        })
        expect(host.replay.reads().length).toBe(readsBefore)
    })

    it('tells a player their queue is gone when the game is called', async () => {
        const host = await withQueue()
        const now = new Date('2026-10-26T12:00:00Z')
        host.game.createdAt = new Date('2026-07-01T12:00:00Z')
        host.game.startedAt = host.game.createdAt
        host.game.lastActionAt = host.game.createdAt

        const ended = await host.service.endStalledGame({
            gameId: host.game.id,
            supportsCalls: async () => true,
            now
        })

        expect(ended).toBe(true)
        expect(host.replay.documents().size).toBe(0)
        expect(host.sentReplayUpdates().at(-1)).toEqual({
            topics: [userTopic('p1')],
            update: { kind: 'cleared', playerId: 'p1', revision: 4 }
        })
    })

    it('dismisses one step, then clears the rest', async () => {
        const host = await withQueue()

        const dismissed = await host.edit('p1', 3, { kind: 'dismiss', actionId: 't1' })
        expect(dismissed.conflict).toBe(false)
        expect(ids(replaced(dismissed.replayUpdate).replay)).toEqual(['s1'])
        expect(host.sentReplayUpdates().at(-1)).toEqual({
            topics: [userTopic('p1')],
            update: dismissed.replayUpdate
        })

        const cleared = await host.edit('p1', 4, { kind: 'clear' })
        expect(cleared).toEqual({
            replayUpdate: { kind: 'cleared', playerId: 'p1', revision: 5 },
            conflict: false
        })
        expect(host.replay.documents().size).toBe(0)
    })

    it('turns a Redo into a queue when one of its steps is skipped', async () => {
        const host = createHost()
        await host.apply(host.tally('t1', 'p1'))
        await host.apply(host.tally('t2', 'p1'))
        await host.apply(host.step('s1', 'p1'))
        await host.undo('t1', 'p1')
        expect(host.replay.metadata().holders.p1.redo).toEqual({ anchorActionIndex: 0 })

        const skipped = await host.edit('p1', 1, { kind: 'dismiss', actionId: 't1' })

        expect(skipped.conflict).toBe(false)
        const state = replaced(skipped.replayUpdate)
        expect(state.redo).toBeUndefined()
        expect(ids(state.replay)).toEqual(['t2', 's1'])
        expect(host.replay.metadata().holders.p1).toMatchObject({
            revision: 2,
            replay: { anchorActionIndex: 0 }
        })
        expect(host.replay.metadata().holders.p1.redo).toBeUndefined()

        await host.replayStep(host.tally('t2-again', 'p1'), 't2')
        const last = await host.replayStep(host.step('s1-again', 'p1'), 's1')
        expect(last.replayUpdate).toEqual({ kind: 'cleared', playerId: 'p1', revision: 4 })
        expect(host.summary()).toEqual(['0:t2-again', '1:s1-again'])
    })

    it('refuses an edit made against a queue that has since changed', async () => {
        const host = await withQueue()
        const sentBefore = host.sentReplayUpdates().length

        const stale = await host.edit('p1', 2, { kind: 'clear' })

        expect(stale.conflict).toBe(true)
        expect(ids(replaced(stale.replayUpdate).replay)).toEqual(['t1', 's1'])
        expect(host.sentReplayUpdates().length).toBe(sentBefore)
        expect((await host.edit('p2', 3, { kind: 'clear' })).conflict).toBe(true)
    })
})

describe('Capture that cannot go wrong for the undo', () => {
    it('still undoes when capturing the undone moves fails', async () => {
        const host = createHost()
        host.game.protectedInformation = true
        await host.apply(host.step('s1', 'p1'))
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const projector = Definition.runtime.visibility.actions
        const project = projector.project.bind(projector)
        vi.spyOn(projector, 'project').mockImplementation((action, perspective, context) => {
            if (perspective.kind === 'player') throw Error('projection failed')
            return project(action, perspective, context)
        })

        const result = await host.undo('s1', 'p1')

        expect(host.summary()).toEqual([])
        expect(result.replayUpdate).toBeUndefined()
        expect(warn).toHaveBeenCalled()
    })

    it('stores each move as its own player sees it', async () => {
        const host = createHost({ activeSeats: 3 })
        host.game.protectedInformation = true
        await host.apply(host.draw('d1', 'p1'))
        await host.apply(host.bid('b2', 'p2', 5))
        await host.apply(host.bid('b3', 'p3', 7))
        const projector = Definition.runtime.visibility.actions
        const canonical = projector.project.bind(projector)
        const project = vi
            .spyOn(projector, 'project')
            .mockImplementation((action, perspective, context) => {
                const projected = canonical(action, perspective, context)
                return perspective.kind === 'player'
                    ? { ...projected, seenBy: perspective.playerId }
                    : projected
            })

        await host.undoByVote('b2', 'p1')

        const captured = project.mock.calls.filter(
            ([, perspective]) => perspective.kind === 'player'
        )
        expect(captured.map(([action, perspective]) => [action.id, perspective])).toEqual([
            ['b2', { kind: 'player', playerId: 'p2' }],
            ['b3', { kind: 'player', playerId: 'p3' }]
        ])

        const stored = host.replay.documents()
        expect([...stored.keys()].sort()).toEqual(['p2', 'p3'])
        expect(stored.get('p2')?.replay?.map((entry) => entry.recorded)).toEqual([
            expect.objectContaining({ id: 'b2', amount: 5, seenBy: 'p2' })
        ])
        expect(stored.get('p3')?.replay?.map((entry) => entry.recorded)).toEqual([
            expect.objectContaining({ id: 'b3', amount: 7, seenBy: 'p3' })
        ])
        for (const { topics, update } of host.sentReplayUpdates()) {
            expect(topics).toEqual([
                userTopic(update.kind === 'replace' ? update.state.playerId : '')
            ])
        }
    })
})

describe('A replaced declaration below a list', () => {
    it('moves the list’s anchor with the history and keeps the list', async () => {
        const host = createHost()
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.undo('s2', 'p2')
        expect(host.replay.metadata().holders.p2.redo).toEqual({ anchorActionIndex: 2 })
        const sentBefore = host.sentReplayUpdates().length

        await host.apply(host.note('n2', 'p3', 'second', 2, 'n1'))

        expect(host.summary()).toEqual(['0:s1', '1:n2'])
        expect(host.replay.metadata().holders.p2.redo).toEqual({ anchorActionIndex: 1 })
        expect(host.replay.metadata().epoch).toBe(1)
        expect(host.sentReplayUpdates().length).toBe(sentBefore)
    })
})

describe('A context the caller may not use', () => {
    it('ignores a replay context sent by someone acting for the player', async () => {
        const host = createHost()
        await host.apply(host.tally('t1', 'p1'))
        await host.apply(host.step('s1', 'p1'))
        await host.undo('s1', 'p1')
        await host.undo('t1', 'p1')
        const context: ActionReplayContext = { kind: 'redo', undoneActionId: 't1' }

        const result = await host.service.applyActionToGame({
            definition: Definition,
            action: host.tally('t1-again', 'p1'),
            user: admin,
            replayContext: context
        })

        expect(result.replayUpdate).toBeUndefined()
        expect(host.replay.metadata().holders.p1.redo).toBeUndefined()
        expect(host.replay.metadata().holders.p1.replay).toEqual({ anchorActionIndex: 0 })
    })
})
