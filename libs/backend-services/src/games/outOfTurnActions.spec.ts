import { afterEach, describe, expect, it, vi } from 'vitest'
import { createSyntheticHost as createHost, recordTurnReminders } from './tests/syntheticHost.js'
import { DEFERRED_TURN_REMINDER_INDEX, FIRST_TURN_REMINDER_INDEX } from './turnReminders.js'
import { assertExists, GameNotificationAction, NotificationCategory } from '@tabletop/common'
import {
    DisallowedActionError,
    DisallowedUndoError,
    GameUpdateCollisionError,
    RacedActionError
} from './errors.js'

afterEach(() => vi.restoreAllMocks())

describe('Out-of-turn Actions on the host', () => {
    it('accepts a declaration from a waiting Player and replaces the one it names', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        expect(host.state().activePlayerIds).toEqual(['p2'])
        await host.apply(host.note('n1', 'p3', 'first'))
        expect(host.summary()).toEqual(['0:s1', '1:n1'])
        expect(host.state().activePlayerIds).toEqual(['p2'])

        const write = vi.mocked(host.store.addActionsToGame)
        write.mockClear()
        await expect(host.apply(host.note('dup', 'p3', 'unnamed', 2))).rejects.toBeInstanceOf(
            DisallowedActionError
        )
        await expect(host.apply(host.note('stale', 'p3', 'stale', 2, 's1'))).rejects.toBeInstanceOf(
            DisallowedActionError
        )
        expect(write).not.toHaveBeenCalled()
        const replaced = await host.apply(host.note('n2', 'p3', 'second', 2, 'n1'))
        expect(write).toHaveBeenCalledTimes(1)
        expect(vi.mocked(host.store.undoActionsFromGame)).not.toHaveBeenCalled()
        expect(host.summary()).toEqual(['0:s1', '1:n2'])
        expect(replaced.actions.map((action) => action.index)).toEqual([1])
        expect(Reflect.get(host.state(), 'notes')).toEqual({ p3: 'second' })
        expect(host.state().actionCount).toBe(2)
    })

    it('keeps the last acting Player when a waiting Player only declares', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        expect(host.game.lastActionPlayerId).toBe('p1')
        await host.apply(host.note('n1', 'p3', 'first'))
        expect(host.game.lastActionPlayerId).toBe('p1')
        await host.apply(host.step('s2', 'p2'))
        expect(host.game.lastActionPlayerId).toBe('p2')
    })

    it('keeps the declaration when the replacement would be invalid without it', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'first'))
        await expect(host.apply(host.note('n2', 'p3', 'invalid', 2, 'n1'))).rejects.toBeInstanceOf(
            DisallowedActionError
        )
        expect(vi.mocked(host.store.undoActionsFromGame)).not.toHaveBeenCalled()
        expect(host.summary()).toEqual(['0:s1', '1:n1'])
        expect(Reflect.get(host.state(), 'notes')).toEqual({ p3: 'first' })
    })

    it('replaces a declaration farther back when the Actions after it did not depend on it', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s2', 'p2'))
        expect(host.summary()).toEqual(['0:s1', '1:n1', '2:s2'])
        await host.apply(host.note('n2', 'p3', 'second', 3, 'n1'))
        expect(host.summary()).toEqual(['0:s1', '1:s2', '2:n2'])
        expect(Reflect.get(host.state(), 'notes')).toEqual({ p3: 'second' })
        expect(host.state().activePlayerIds).toEqual(['p3'])
    })

    it('shows everybody the old and the new declaration change places at once', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s2', 'p2'))
        const send = vi.mocked(host.notifications.sendNotification)
        send.mockClear()
        await host.apply(host.note('n2', 'p3', 'second', 3, 'n1'))
        const sent = send.mock.calls.flatMap(([{ notification }]) =>
            notification.type === NotificationCategory.Game ? [notification] : []
        )
        const shown = sent.filter(({ action }) => action !== GameNotificationAction.Update)
        expect(shown.length).toBeGreaterThan(0)
        for (const { action, data } of shown) {
            expect(action).toBe(GameNotificationAction.UndoAction)
            expect(data).toMatchObject({
                checksum: host.state().actionChecksum,
                undoneActionId: 'n1',
                redoneActions: [
                    { id: 's2', index: 1 },
                    { id: 'n2', index: 2 }
                ],
                canonicalReplay: { actionIds: ['s2', 'n2'] }
            })
        }
    })

    it('keeps the old declaration until the new one is in place', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'first'))
        const seen: string[][] = []
        const write = vi.mocked(host.store.addActionsToGame)
        write.mockImplementationOnce(async () => {
            seen.push(host.summary())
            await host.apply(host.step('s2', 'p2'))
            seen.push(host.summary())
            throw new GameUpdateCollisionError({ id: host.game.id })
        })
        await host.apply(host.note('n2', 'p3', 'second', 2, 'n1'))
        expect(seen).toEqual([
            ['0:s1', '1:n1'],
            ['0:s1', '1:n1', '2:s2']
        ])
        expect(host.summary()).toEqual(['0:s1', '1:s2', '2:n2'])
        expect(Reflect.get(host.state(), 'notes')).toEqual({ p3: 'second' })
    })

    it('works the replacement out again when moves land while it reads the history', async () => {
        const host = createHost({ activeSeats: 3 })
        await host.apply(host.note('n1', 'p3', 'first'))
        const replacement = host.note('n2', 'p3', 'second', 1, 'n1')
        const read = vi.mocked(host.store.readGameData)
        const history = read.getMockImplementation()
        assertExists(history, 'The synthetic host reads its history here')
        read.mockImplementationOnce(async (gameId, reader) => {
            await host.apply(host.draw('d1', 'p1'))
            await host.apply(host.bid('b1', 'p2', 6))
            return history(gameId, reader)
        })
        await host.apply(replacement)
        expect(host.actions().map(({ type }) => type)).toEqual([
            'draw',
            'openAuction',
            'bid',
            'note'
        ])
        expect(Reflect.get(host.state(), 'notes')).toEqual({ p3: 'second' })
    })

    it('appends an unnamed declaration once another Action follows the standing one', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'first'))
        await host.apply(host.step('s2', 'p2'))
        await host.apply(host.note('n2', 'p3', 'second', 1))
        expect(vi.mocked(host.store.undoActionsFromGame)).not.toHaveBeenCalled()
        expect(host.summary()).toEqual(['0:s1', '1:n1', '2:s2', '3:n2'])
    })

    it('does not let a declaration block another Player’s Undo and re-applies it afterwards', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.step('s2', 'p2'))
        await host.apply(host.note('n1', 'p1', 'standing'))
        expect(host.summary()).toEqual(['0:s1', '1:s2', '2:n1'])

        await host.undo('s2', 'p2')
        expect(host.summary()).toEqual(['0:s1', '1:n1'])
        expect(host.state().activePlayerIds).toEqual(['p2'])
        expect(Reflect.get(host.state(), 'notes')).toEqual({ p1: 'standing' })

        await expect(host.undo('s1', 'p2')).rejects.toBeInstanceOf(DisallowedUndoError)
    })

    it('drops a standing declaration the position restored by Undo no longer accepts', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'needs board'))
        expect(host.summary()).toEqual(['0:s1', '1:n1'])

        await host.undo('s1', 'p1')
        expect(host.summary()).toEqual([])
        expect(Reflect.get(host.state(), 'notes')).toBeUndefined()
    })

    it('drops a standing declaration that would act at once in the position Undo restored', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p3', 'acts on empty board'))
        expect(host.summary()).toEqual(['0:s1', '1:n1'])

        await host.undo('s1', 'p1')
        expect(host.summary()).toEqual([])
        expect(Reflect.get(host.state(), 'notes')).toBeUndefined()
        expect(Reflect.get(host.state(), 'currentAuction')).toBeUndefined()
    })

    it('undoes a declaration that acted at once like any other Action', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.note('n1', 'p2', 'acts now'))
        expect(host.summary().slice(0, 2)).toEqual(['0:s1', '1:n1'])
        expect(host.summary()).toHaveLength(3)
        await expect(host.undo('s1', 'p1')).rejects.toBeInstanceOf(DisallowedUndoError)

        await host.undo('n1', 'p2')
        expect(host.summary()).toEqual(['0:s1'])
        expect(Reflect.get(host.state(), 'notes')).toBeUndefined()
        expect(Reflect.get(host.state(), 'currentAuction')).toBeUndefined()
    })
})

describe('Instructed Actions on the host', () => {
    /** p2 and p3 tell the machine to step for them; p1's step lets both play, back to p1. */
    async function instructedTurns() {
        const host = createHost()
        await host.apply(host.note('n2', 'p2', 'auto step'))
        await host.apply(host.note('n3', 'p3', 'auto step'))
        await host.apply(host.step('s1', 'p1'))
        const instructed = host.actions().filter((action) => action.instructedBy !== undefined)
        expect(instructed.map((action) => action.playerId)).toEqual(['p2', 'p3'])
        expect(host.state().activePlayerIds).toEqual(['p1'])
        return { host, p2Step: instructed[0].id, p3Step: instructed[1].id }
    }

    it('returns a Player to the turn their instruction played, with the instruction stopped', async () => {
        const { host, p2Step } = await instructedTurns()
        await host.undo(p2Step, 'p2')
        expect(host.summary()).toEqual(['0:n2', '1:n3', '2:s1', `3:${p2Step}-undone`])
        expect(host.state().activePlayerIds).toEqual(['p2'])
        expect(Reflect.get(host.state(), 'notes')).toEqual({ p2: 'stopped', p3: 'auto step' })
    })

    it('keeps an earlier instructed turn when a later Player undoes theirs', async () => {
        const { host, p2Step, p3Step } = await instructedTurns()
        await host.undo(p3Step, 'p3')
        expect(host.summary()).toEqual([
            '0:n2',
            '1:n3',
            '2:s1',
            `3:${p2Step}`,
            `4:${p3Step}-undone`
        ])
        expect(host.state().activePlayerIds).toEqual(['p3'])
    })

    it('refuses another Player’s instructed turn, and one another Player has since played past', async () => {
        const { host, p2Step, p3Step } = await instructedTurns()
        await expect(host.undo(p2Step, 'p3')).rejects.toBeInstanceOf(DisallowedUndoError)
        await host.apply(host.step('s2', 'p1'))
        await expect(host.undo(p3Step, 'p3')).rejects.toBeInstanceOf(DisallowedUndoError)
    })
})

describe('Sequenced Out-of-Turn Actions on the host', () => {
    it('records a commuting race after the Action it raced and reports that Action', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        const result = await host.apply(host.tally('t1', 'p3', 0))
        expect(host.summary()).toEqual(['0:s1', '1:t1'])
        expect(result.actions.map((action) => action.index)).toEqual([1])
        expect(result.missingActions?.map((action) => action.id)).toEqual(['s1'])
        expect(Reflect.get(host.state(), 'tallies')).toEqual({ p3: 1 })
        expect(host.state().activePlayerIds).toEqual(['p2'])
    })

    it('records a turn-taking Action that raced a sequenced one', async () => {
        const host = createHost()
        await host.apply(host.tally('t1', 'p3'))
        const late = host.step('s1', 'p1')
        late.index = 0
        await host.apply(late)
        expect(host.summary()).toEqual(['0:t1', '1:s1'])
    })

    it('rejects a race whose outcome depends on the order', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await expect(host.apply(host.tally('t1', 'p3', 0, { board: true }))).rejects.toBeInstanceOf(
            RacedActionError
        )
        expect(host.summary()).toEqual(['0:s1'])
    })

    it('rejects a turn-taking Action that needed the one it raced', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        const late = host.step('s2', 'p2')
        late.index = 0
        await expect(host.apply(late)).rejects.toBeInstanceOf(RacedActionError)
        expect(host.summary()).toEqual(['0:s1'])
    })

    it('says another acted first when the rules no longer allow what may land', async () => {
        const host = createHost({ activeSeats: 3 })
        const late = host.bid('b1', 'p2', 5, 'bids')
        await expect(host.apply(late)).rejects.not.toBeInstanceOf(RacedActionError)
        await host.apply(host.note('n1', 'p3', 'hello'))
        await expect(host.apply(late)).rejects.toBeInstanceOf(RacedActionError)
    })

    it('blocks another Player’s Undo and is undone only by its own Player', async () => {
        const host = createHost()
        await host.apply(host.step('s1', 'p1'))
        await host.apply(host.tally('t1', 'p3'))
        await expect(host.undo('s1', 'p1')).rejects.toBeInstanceOf(DisallowedUndoError)
        await expect(host.undo('t1', 'p1')).rejects.toBeInstanceOf(DisallowedUndoError)
        await host.undo('t1', 'p3')
        expect(host.summary()).toEqual(['0:s1'])
        expect(Reflect.get(host.state(), 'tallies')).toBeUndefined()
    })
})

describe('Turn reminders', () => {
    function remindedHost(options?: { activeSeats?: number }) {
        const host = createHost(options)
        return { ...host, ...recordTurnReminders(host) }
    }

    it('reminds the next Player a minute after the turn passes to them', async () => {
        const host = remindedHost()
        await host.apply(host.step('s1', 'p1'))
        expect(host.reminderTimings()).toEqual([
            { userId: 'p2', reminderIndex: FIRST_TURN_REMINDER_INDEX, delay: 60 }
        ])
    })

    it('reminds a Player four hours after an Action that leaves them active', async () => {
        const host = remindedHost()
        await host.apply(host.tally('t1', 'p1'))
        expect(host.state().activePlayerIds).toEqual(['p1'])
        expect(host.reminderTimings()).toEqual([
            { userId: 'p1', reminderIndex: DEFERRED_TURN_REMINDER_INDEX, delay: 4 * 60 * 60 }
        ])
    })

    it('replaces the earlier chain of a Player who acts and keeps the turn', async () => {
        const host = remindedHost()
        await host.apply(host.tally('t1', 'p1'))
        await host.apply(host.tally('t2', 'p1'))
        const [first, second] = host.reminders()
        expect(first.notificationId).not.toBe(second.notificationId)
        expect(host.chainFor('p1')).toBe(second.notificationId)
    })

    it('leaves the chains of other active Players alone when one acts', async () => {
        const host = remindedHost({ activeSeats: 2 })
        expect(host.state().activePlayerIds).toEqual(['p1', 'p2'])
        await host.apply(host.tally('t1', 'p1'))
        expect(host.reminderTimings().map(({ userId }) => userId)).toEqual(['p1'])
    })

    it('does not remind a waiting Player who acts out of turn', async () => {
        const host = remindedHost()
        await host.apply(host.tally('t1', 'p3'))
        expect(host.state().activePlayerIds).toEqual(['p1'])
        expect(host.reminders()).toEqual([])
    })

    it('restarts the chain of a Player whose own Undo gives them the turn back', async () => {
        const host = remindedHost()
        await host.apply(host.step('s1', 'p1'))
        host.forgetReminders()

        await host.undo('s1', 'p1')
        expect(host.state().activePlayerIds).toEqual(['p1'])
        expect(host.reminderTimings()).toEqual([
            { userId: 'p1', reminderIndex: DEFERRED_TURN_REMINDER_INDEX, delay: 4 * 60 * 60 }
        ])
        expect(host.chainFor('p1')).toBe(host.reminders()[0].notificationId)
    })
})
