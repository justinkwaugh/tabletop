import { afterEach, describe, expect, it, vi } from 'vitest'
import {
    assertExists,
    GameCallKind,
    GameEngine,
    GameResult,
    GameStatus,
    PlayerVoteKind,
    UserNotificationAction,
    type Notification
} from '@tabletop/common'
import { SyntheticDefinition as Definition } from './tests/syntheticGame.js'
import { createSyntheticHost, recordTurnReminders, syntheticUser } from './tests/syntheticHost.js'
import { DEFERRED_TURN_REMINDER_INDEX, FIRST_TURN_REMINDER_INDEX } from './turnReminders.js'
import {
    DisallowedActionError,
    DisallowedPlayerVoteError,
    DisallowedUndoError,
    GameUpdateCollisionError
} from './errors.js'

afterEach(() => vi.restoreAllMocks())

function createHost(playerIds?: string[]) {
    const host = createSyntheticHost({ playerIds })
    const preview = (actionIndex: number, by: string) =>
        host.service.previewUndoVote({
            definition: Definition,
            gameId: host.game.id,
            actionIndex,
            user: syntheticUser(by)
        })
    const previewAction = (targetActionId: string, by: string) =>
        host.service.previewUndoVote({
            definition: Definition,
            gameId: host.game.id,
            targetActionId,
            user: syntheticUser(by)
        })
    const open = (target: { targetActionId: string; actionIndex?: number }, by: string) =>
        host.service.openUndoVote({
            definition: Definition,
            gameId: host.game.id,
            ...target,
            user: syntheticUser(by)
        })
    const beforeNextUpdate = (act: () => Promise<unknown>) => {
        const update = vi.mocked(host.store.updateGame)
        const write = update.getMockImplementation()
        assertExists(write, 'The synthetic host updates games')
        update.mockImplementationOnce(async (change) => {
            await act()
            return write(change)
        })
    }
    const request = async (actionIndex: number, by: string) => {
        const { targetActionId } = await preview(actionIndex, by)
        return open({ targetActionId, actionIndex }, by)
    }
    const vote = (approve: boolean, by: string) => {
        const target = {
            gameId: host.game.id,
            voteId: host.game.vote?.id ?? 'none',
            user: syntheticUser(by)
        }
        return approve
            ? host.service.approveVote({ definition: Definition, ...target })
            : host.service.declineVote(target)
    }
    const withdraw = (by: string) =>
        host.service.withdrawVote({
            gameId: host.game.id,
            voteId: host.game.vote?.id ?? 'none',
            user: syntheticUser(by)
        })
    const sentUserNotifications = () =>
        vi
            .mocked(host.notifications.sendNotification)
            .mock.calls.map(([{ notification }]) => notification)
            .filter((notification: Notification) => notification.type === 'user')
    return {
        ...host,
        preview,
        previewAction,
        open,
        beforeNextUpdate,
        request,
        vote,
        withdraw,
        sentUserNotifications
    }
}

describe('Undo votes', () => {
    it('previews what going back would undo', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))

        expect(await host.preview(0, 'p1')).toEqual({
            targetActionId: 's1',
            targetActionIndex: 0,
            affectedPlayerIds: ['p1', 'p2'],
            ownUndoReaches: false
        })
        expect((await host.preview(1, 'p2')).ownUndoReaches).toBe(true)
    })

    it('counts a player whose instruction played a turn it would undo', async () => {
        const host = createHost()
        await host.apply(host.note('n2', 'p2', 'auto step'))
        await host.apply(host.step('s1', 'p1'))
        const preview = await host.preview(2, 'p3')
        expect(preview.affectedPlayerIds).toEqual(['p2'])
    })

    it('undoes once every player agrees and closes the vote', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))

        await host.request(0, 'p1')
        expect(host.game.vote).toMatchObject({
            initiatorPlayerId: 'p1',
            targetActionId: 's1',
            approvingPlayerIds: ['p1']
        })
        expect(host.sentUserNotifications()).toEqual([
            expect.objectContaining({
                action: UserNotificationAction.PlayerVoteRequested,
                data: expect.objectContaining({ user: { id: 'p2' } })
            }),
            expect.objectContaining({
                action: UserNotificationAction.PlayerVoteRequested,
                data: expect.objectContaining({ user: { id: 'p3' } })
            })
        ])

        await host.vote(true, 'p2')
        expect(host.summary()).toEqual(['0:s1', '1:s2'])
        expect(host.game.vote?.approvingPlayerIds).toEqual(['p1', 'p2'])

        await host.vote(true, 'p3')
        expect(host.summary()).toEqual([])
        expect(host.game.vote).toBeUndefined()
        expect(host.state().activePlayerIds).toEqual(['p1'])
    })

    it('keeps play going for players who answered and undoes the later moves too', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(1, 'p1')
        await expect(host.apply(host.step('s3', 'p3'))).rejects.toBeInstanceOf(
            DisallowedActionError
        )

        await host.vote(true, 'p3')
        await host.apply(host.step('s3', 'p3'))
        expect(host.summary()).toEqual(['0:s1', '1:s2', '2:s3'])
        await host.vote(true, 'p2')
        expect(host.summary()).toEqual(['0:s1'])
        expect(host.state().activePlayerIds).toEqual(['p2'])
    })

    it('keeps a held-up player’s declaration when they try to replace it', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')

        const undo = vi.mocked(host.store.undoActionsFromGame)
        undo.mockClear()
        await expect(host.apply(host.note('n2', 'p3', 'second', 3, 'n1'))).rejects.toBeInstanceOf(
            DisallowedActionError
        )
        expect(undo).not.toHaveBeenCalled()
        expect(host.summary()).toEqual(['0:s1', '1:n1', '2:s2'])
    })

    it('goes back across an action that revealed information', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.draw('d1', 'p2'))
        expect((await host.preview(1, 'p2')).ownUndoReaches).toBe(false)

        await host.request(1, 'p1')
        await host.vote(true, 'p2')
        await host.vote(true, 'p3')
        expect(host.summary()).toEqual(['0:s1'])
    })

    it('closes the vote when any player declines', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')

        await host.vote(false, 'p3')
        expect(host.game.vote).toBeUndefined()
        expect(host.summary()).toEqual(['0:s1', '1:s2'])
    })

    it('tells the player who asked when their undo request is declined', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        vi.mocked(host.notifications.sendNotification).mockClear()

        await host.vote(false, 'p3')
        expect(host.sentUserNotifications()).toEqual([
            expect.objectContaining({
                action: UserNotificationAction.UndoVoteDeclined,
                data: expect.objectContaining({
                    user: { id: 'p1' },
                    decliner: { id: 'p3', name: 'p3' }
                })
            })
        ])

        vi.mocked(host.notifications.sendNotification).mockClear()
        await host.vote(false, 'p2')
        expect(host.sentUserNotifications()).toEqual([])
    })

    it.each([
        ['withdraws', (host: ReturnType<typeof createHost>) => host.withdraw('p1')],
        ['declines', (host: ReturnType<typeof createHost>) => host.vote(false, 'p1')]
    ])('tells nobody when the player who asked %s', async (_, close) => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        vi.mocked(host.notifications.sendNotification).mockClear()

        await close(host)
        expect(host.game.vote).toBeUndefined()
        expect(host.sentUserNotifications()).toEqual([])
    })

    it('lets only the player who asked withdraw the vote', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')

        await expect(host.withdraw('p2')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
        await host.withdraw('p1')
        expect(host.game.vote).toBeUndefined()
    })

    it('refuses a vote the player could undo alone, or while another is open', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await expect(host.request(0, 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)

        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        await expect(host.request(1, 'p3')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
    })

    it('goes back to the named action wherever it has moved since it was seen', async () => {
        const host = createHost()
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.apply(host.note('n2', 'p3', 'second', 3, 'n1'))
        expect(host.summary()).toEqual(['0:s1', '1:s2', '2:n2'])

        expect(await host.previewAction('s1', 'p1')).toMatchObject({
            targetActionId: 's1',
            targetActionIndex: 0
        })
        await host.open({ targetActionId: 's1', actionIndex: 1 }, 'p1')
        expect(host.game.vote).toMatchObject({ targetActionId: 's1', targetActionIndex: 0 })
    })

    it('looks for the target again when the history changes as the vote opens', async () => {
        const host = createHost()
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        host.beforeNextUpdate(() => host.apply(host.note('n2', 'p3', 'second', 3, 'n1')))
        await host.open({ targetActionId: 's1' }, 'p1')
        expect(host.game.vote).toMatchObject({ targetActionId: 's1', targetActionIndex: 0 })
    })

    it('opens no vote on a target undone as the vote opens', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        host.beforeNextUpdate(() => host.undo('s2', 'p2'))
        await expect(host.open({ targetActionId: 's2' }, 'p1')).rejects.toBeInstanceOf(
            DisallowedPlayerVoteError
        )
        expect(host.game.vote).toBeUndefined()
    })

    it('refuses a request whose target is gone', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await expect(host.previewAction('gone', 'p1')).rejects.toMatchObject({
            metadata: { reason: 'the history has changed' }
        })
        await expect(host.open({ targetActionId: 'gone' }, 'p1')).rejects.toBeInstanceOf(
            DisallowedPlayerVoteError
        )
    })

    it('keeps the vote on its target when an earlier declaration is replaced', async () => {
        const host = createHost()
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(1, 'p3')
        await host.apply(host.note('n2', 'p3', 'second', 3, 'n1'))

        expect(host.summary()).toEqual(['0:s1', '1:s2', '2:n2'])
        expect(host.game.vote).toMatchObject({ targetActionId: 's1', targetActionIndex: 0 })

        await host.vote(true, 'p1')
        await host.vote(true, 'p2')
        expect(host.summary()).toEqual(['0:n2'])
        expect(host.game.vote).toBeUndefined()
    })

    it('closes the vote when its target is undone another way', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(1, 'p1')

        await host.undo('s2', 'p2')
        expect(host.game.vote).toBeUndefined()
    })

    it('refuses votes in hotseat games', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))

        host.game.hotseat = true
        await expect(host.preview(0, 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
    })

    it('undoes a tournament game once every player agrees, until it ends', async () => {
        const host = createHost()
        host.game.tournament = { tournamentId: 't', stageId: 's', tableId: 'x', scheduleId: 'y' }
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))

        await host.request(0, 'p1')
        await host.vote(true, 'p2')
        await host.vote(true, 'p3')
        expect(host.summary()).toEqual([])
        expect(host.game.vote).toBeUndefined()

        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        host.game.status = GameStatus.Finished
        await expect(host.preview(0, 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
    })

    it('closes an open undo vote when a tournament game ends', async () => {
        const host = createHost()
        host.game.tournament = { tournamentId: 't', stageId: 's', tableId: 'x', scheduleId: 'y' }
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        await host.vote(true, 'p2')
        await host.vote(true, 'p3')
        expect(host.game.vote).toBeUndefined()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        await host.vote(true, 'p3')
        const execute = GameEngine.prototype.executeCanonicalAction
        vi.spyOn(GameEngine.prototype, 'executeCanonicalAction').mockImplementationOnce(function (
            this: GameEngine,
            input
        ) {
            const executed = execute.call(this, input)
            executed.updatedState.result = GameResult.Win
            executed.updatedState.winningPlayerIds = ['p1']
            return executed
        })
        await host.apply(host.step('s3', 'p3'))
        expect(host.game.status).toBe(GameStatus.Finished)
        expect(host.game.vote).toBeUndefined()
    })

    it('keeps an open undo vote when an ordinary game ends, since agreeing reopens it', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        await host.vote(true, 'p3')
        const execute = GameEngine.prototype.executeCanonicalAction
        vi.spyOn(GameEngine.prototype, 'executeCanonicalAction').mockImplementationOnce(function (
            this: GameEngine,
            input
        ) {
            const executed = execute.call(this, input)
            executed.updatedState.result = GameResult.Win
            executed.updatedState.winningPlayerIds = ['p1']
            return executed
        })
        await host.apply(host.step('s3', 'p3'))
        expect(host.game.status).toBe(GameStatus.Finished)
        expect(host.game.vote).toMatchObject({ kind: PlayerVoteKind.Undo, targetActionId: 's1' })
    })

    it('retries the undo when another action lands at the same moment', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        await host.vote(true, 'p2')

        const undo = vi.mocked(host.store.undoActionsFromGame)
        const stored = undo.getMockImplementation()
        undo.mockImplementationOnce(async () => {
            throw new GameUpdateCollisionError({ id: host.game.id })
        })
        if (stored) undo.mockImplementation(stored)
        await host.vote(true, 'p3')
        expect(host.summary()).toEqual([])
        expect(host.game.vote).toBeUndefined()
    })

    it('reminds the Player whose turn it becomes when the vote passes', async () => {
        const host = createHost()
        const reminders = recordTurnReminders(host)
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')
        await host.vote(true, 'p2')
        reminders.forgetReminders()

        await host.vote(true, 'p3')
        expect(host.state().activePlayerIds).toEqual(['p1'])
        expect(reminders.reminderTimings()).toEqual([
            { userId: 'p1', reminderIndex: FIRST_TURN_REMINDER_INDEX, delay: 60 }
        ])
    })

    it('reminds the Player whose turn it was and stays when the vote passes', async () => {
        const host = createHost()
        const reminders = recordTurnReminders(host)
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.tally('t1', 'p2'))
        await host.apply(host.tally('t2', 'p2'))
        await host.request(1, 'p1')
        await host.vote(true, 'p2')
        reminders.forgetReminders()

        await host.vote(true, 'p3')
        expect(host.summary()).toEqual(['0:s1'])
        expect(host.state().activePlayerIds).toEqual(['p2'])
        expect(reminders.reminderTimings()).toEqual([
            { userId: 'p2', reminderIndex: FIRST_TURN_REMINDER_INDEX, delay: 60 }
        ])
    })

    it('reminds the last Player to agree later when the turn becomes theirs', async () => {
        const host = createHost()
        const reminders = recordTurnReminders(host)
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(1, 'p1')
        await host.vote(true, 'p3')
        reminders.forgetReminders()

        await host.vote(true, 'p2')
        expect(host.state().activePlayerIds).toEqual(['p2'])
        expect(reminders.reminderTimings()).toEqual([
            { userId: 'p2', reminderIndex: DEFERRED_TURN_REMINDER_INDEX, delay: 4 * 60 * 60 }
        ])
    })

    it('needs only the players with accounts to agree', async () => {
        const host = createHost()
        delete host.game.players[2].userId
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.request(0, 'p1')

        await host.vote(true, 'p2')
        expect(host.summary()).toEqual([])
    })
})

describe('Call votes', () => {
    function createCallHost(playerIds?: string[]) {
        const host = createHost(playerIds)
        const call = (
            declaredWinnerId: string | undefined,
            by: string,
            publishedUiSupportsCalls = true
        ) =>
            host.service.requestCall({
                definition: Definition,
                gameId: host.game.id,
                declaredWinnerId,
                publishedUiSupportsCalls,
                user: syntheticUser(by)
            })
        return { ...host, call }
    }

    it('ends the game once a strict majority agrees, with the declared winner', async () => {
        const host = createCallHost()
        await host.apply(host.step('s1', 'p1'))
        await host.call('p2', 'p1')
        expect(host.game.vote).toMatchObject({
            kind: PlayerVoteKind.Call,
            declaredWinnerId: 'p2',
            approvingPlayerIds: ['p1']
        })
        expect(host.state().result).toBeUndefined()

        await host.vote(true, 'p3')
        expect(host.game.vote).toBeUndefined()
        expect(host.game.call).toEqual({
            kind: GameCallKind.Called,
            initiatorPlayerId: 'p1',
            declaredWinnerId: 'p2',
            approvingPlayerIds: ['p1', 'p3'],
            decliningPlayerIds: []
        })
        expect(host.game.status).toBe(GameStatus.Finished)
        expect(host.state()).toMatchObject({
            result: GameResult.Win,
            winningPlayerIds: ['p2'],
            activePlayerIds: []
        })
        expect(host.summary()).toEqual(['0:s1', expect.stringMatching(/^1:/)])
    })

    it('abandons the game when nobody is declared the winner', async () => {
        const host = createCallHost()
        await host.call(undefined, 'p1')
        await host.vote(true, 'p2')
        expect(host.state()).toMatchObject({ result: GameResult.Abandoned, winningPlayerIds: [] })
    })

    it('fails once a majority is out of reach and play goes on', async () => {
        const host = createCallHost()
        await host.call(undefined, 'p1')
        await host.vote(false, 'p2')
        expect(
            host.game.vote?.kind === PlayerVoteKind.Call && host.game.vote.decliningPlayerIds
        ).toEqual(['p2'])
        vi.mocked(host.notifications.sendNotification).mockClear()
        await host.vote(false, 'p3')
        expect(host.game.vote).toBeUndefined()
        expect(host.state().result).toBeUndefined()
        expect(host.sentUserNotifications()).toEqual([])
        await host.apply(host.step('s1', 'p1'))
    })

    it('concedes at once in a two-player game and makes the opponent the winner', async () => {
        const host = createCallHost(['p1', 'p2'])
        await expect(host.call(undefined, 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
        await expect(host.call('p1', 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)

        await host.call('p2', 'p1')
        expect(host.game.vote).toBeUndefined()
        expect(host.game.call?.kind).toBe(GameCallKind.Conceded)
        expect(host.state()).toMatchObject({ result: GameResult.Win, winningPlayerIds: ['p2'] })
        expect(host.sentUserNotifications()).toEqual([])
    })

    it('lets a player concede a knockout game, but no other tournament game', async () => {
        const host = createCallHost(['p1', 'p2'])
        host.game.tournament = { tournamentId: 't', stageId: 's', tableId: 'x', scheduleId: 'y' }
        await expect(host.call('p2', 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
        host.game.concedable = true
        const enqueue = vi.mocked(host.tasks.createPushTask).mockResolvedValue(undefined)
        await host.call('p2', 'p1')
        expect(host.game.call?.kind).toBe(GameCallKind.Conceded)
        expect(host.state()).toMatchObject({ result: GameResult.Win, winningPlayerIds: ['p2'] })
        // The conceded Game's Table settles, so the Tournament's dispatch wakes.
        expect(enqueue).toHaveBeenCalledWith(
            expect.objectContaining({
                path: '/tournaments/dispatch',
                payload: { tournamentId: 't' }
            })
        )
    })

    it('refuses calls before the published UI supports them', async () => {
        const host = createCallHost()
        await expect(host.call(undefined, 'p1', false)).rejects.toBeInstanceOf(
            DisallowedPlayerVoteError
        )
    })

    it('refuses a winner who is not a player and calls once the game is over', async () => {
        const host = createCallHost()
        await expect(host.call('stranger', 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
        await host.call(undefined, 'p1')
        await host.vote(true, 'p2')
        await expect(host.call(undefined, 'p3')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
    })

    it('opens no call once the game has ended after the request read it', async () => {
        const host = createCallHost()
        const execute = GameEngine.prototype.executeCanonicalAction
        vi.spyOn(GameEngine.prototype, 'executeCanonicalAction').mockImplementationOnce(function (
            this: GameEngine,
            input
        ) {
            const executed = execute.call(this, input)
            executed.updatedState.result = GameResult.Abandoned
            return executed
        })
        await host.apply(host.step('s1', 'p1'))
        expect(host.game.status).toBe(GameStatus.Finished)

        const find = vi.mocked(host.store.findGameById)
        const current = find.getMockImplementation()
        find.mockImplementationOnce(async (id, withState) => {
            const found = await current?.(id, withState)
            return found && { ...found, status: GameStatus.Started }
        })
        await expect(host.call(undefined, 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
        expect(host.game.vote).toBeUndefined()
    })

    it('refuses an approval from a player who declined', async () => {
        const host = createCallHost()
        await host.call(undefined, 'p1')
        await host.vote(false, 'p2')
        await expect(host.vote(true, 'p2')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
        expect(host.game.vote).toMatchObject({
            approvingPlayerIds: ['p1'],
            decliningPlayerIds: ['p2']
        })
    })

    it('refuses a passed call once the game has ended by its rules', async () => {
        const host = createCallHost()
        await host.call(undefined, 'p1')
        const find = vi.mocked(host.store.findGameById)
        const current = find.getMockImplementation()
        find.mockImplementation(async (id, withState) => {
            const found = await current?.(id, withState)
            return found && withState ? { ...found, status: GameStatus.Finished } : found
        })
        await expect(host.vote(true, 'p2')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
        expect(host.game.vote).toBeUndefined()
    })

    it('closes a passed call that cannot be appended', async () => {
        const host = createCallHost()
        await host.call(undefined, 'p1')
        vi.mocked(host.store.addActionsToGame).mockImplementation(async () => {
            throw new GameUpdateCollisionError({ id: host.game.id })
        })
        await expect(host.vote(true, 'p2')).rejects.toThrow()
        expect(host.game.vote).toBeUndefined()
        expect(host.state().result).toBeUndefined()
    })

    it('stops players undoing a called game', async () => {
        const host = createCallHost()
        await host.apply(host.step('s1', 'p1'))
        await host.call(undefined, 'p1')
        await host.vote(true, 'p2')
        await expect(host.undo('s1', 'p1')).rejects.toBeInstanceOf(DisallowedUndoError)
        await expect(host.preview(0, 'p1')).rejects.toBeInstanceOf(DisallowedPlayerVoteError)
    })

    it('closes an open call when the game ends by its rules', async () => {
        const host = createCallHost()
        await host.call(undefined, 'p1')
        const execute = GameEngine.prototype.executeCanonicalAction
        vi.spyOn(GameEngine.prototype, 'executeCanonicalAction').mockImplementationOnce(function (
            this: GameEngine,
            input
        ) {
            const executed = execute.call(this, input)
            executed.updatedState.result = GameResult.Abandoned
            return executed
        })
        await host.apply(host.step('s1', 'p1'))
        expect(host.game.vote).toBeUndefined()
    })

    it('retries the call when another action lands at the same moment', async () => {
        const host = createCallHost()
        await host.call(undefined, 'p1')

        const add = vi.mocked(host.store.addActionsToGame)
        const stored = add.getMockImplementation()
        add.mockImplementationOnce(async () => {
            throw new GameUpdateCollisionError({ id: host.game.id })
        })
        if (stored) add.mockImplementation(stored)
        await host.vote(true, 'p2')
        expect(host.state().result).toBe(GameResult.Abandoned)
    })
})
