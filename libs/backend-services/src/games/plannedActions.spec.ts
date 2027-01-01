import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
    type GameState,
    ActionSource,
    MAX_PLAN_LENGTH,
    NotificationCategory,
    PlanStanding,
    ReplayNotificationAction,
    Role,
    assertExists,
    seenPosition,
    type GameAction
} from '@tabletop/common'
import {
    createPavingGame,
    done,
    isPavingGameState,
    pave,
    pavingGameInfo,
    pavingGameRuntime
} from '@tabletop/common/test-fixtures/paving-game'
import { RedisCacheService } from '../cache/cacheService.js'
import { userTopic } from '../notifications/topics.js'
import { UserService } from '../users/userService.js'
import { RacedActionError } from './errors.js'
import { PLAN_DELAY_MS, PlayPlansTask } from './gamePlans.js'
import { createSyntheticHost, recordTurnReminders, syntheticUser } from './tests/syntheticHost.js'
import * as Value from 'typebox/value'

const definition = { info: pavingGameInfo, runtime: pavingGameRuntime }

beforeEach(() => void vi.useFakeTimers({ now: Date.UTC(2026, 0, 1) }))
afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
})

const roundOf = (state: GameState) => (isPavingGameState(state) ? state.round : 1)

// p1 holds the fields a and b, and p3 holds c. The others wait for them until their holder is done.
function createHost({ late = [] }: { late?: string[] } = {}) {
    const { game, state } = createPavingGame()
    state.late = late
    const host = createSyntheticHost({}, { definition, game, state })
    const reminders = recordTurnReminders(host)
    const { service, notifications } = host
    vi.spyOn(host.store, 'getGameEtag').mockResolvedValue('etag')
    vi.spyOn(RedisCacheService.prototype, 'delete').mockResolvedValue()
    vi.spyOn(UserService.prototype, 'getUserByUsername').mockImplementation(async (username) => ({
        ...syntheticUser(username),
        username
    }))
    const at = <T extends GameAction>(action: T) => ({
        ...action,
        index: host.state().actionCount
    })
    const play = (action: GameAction, redoes?: string) =>
        host.apply(at(action), redoes ? { kind: 'redo', undoneActionId: redoes } : undefined)
    const planningAhead = (playerId: string) =>
        at({
            id: `${playerId}-plan`,
            gameId: game.id,
            type: 'planAhead',
            source: ActionSource.User as const,
            playerId,
            simultaneousGroupId: `round-${roundOf(host.state())}`
        })
    const startPlan = (playerId: string, ...plan: GameAction[]) =>
        service.applyActionToGame({
            definition,
            action: planningAhead(playerId),
            user: syntheticUser(playerId),
            plan
        })
    /** A plan its Player starts now, which reaches the host only once the result is called. */
    const startPlanLate = (playerId: string, ...plan: GameAction[]) => {
        const action = planningAhead(playerId)
        const seen = seenPosition(host.state(), host.actions(), action)
        const user = syntheticUser(playerId)
        return () => service.applyActionToGame({ definition, action, user, plan, seen })
    }
    const edit = (playerId: string, expectedRevision: number, steps: GameAction[]) =>
        service.editPlan({
            definition,
            gameId: game.id,
            user: syntheticUser(playerId),
            expectedRevision,
            steps
        })
    const playOwn = (playerId: string) =>
        service.playOwnPlan({ definition, gameId: game.id, user: syntheticUser(playerId) })
    const load = (playerId: string) =>
        service.getGameForUser({ gameId: game.id, user: syntheticUser(playerId) })
    /** What every load starts with, also the one that finds nothing new. */
    const open = (playerId: string) =>
        service.getGameEtagForUser({ gameId: game.id, user: syntheticUser(playerId) })
    const handOver = async (playerId: string, username: string) => {
        const administrator = syntheticUser('admin')
        await service.handOverSeatAsAdministrator({
            gameId: game.id,
            playerId,
            username,
            administrator
        })
    }
    const planTasks = () =>
        vi
            .mocked(host.tasks.createPushTask)
            .mock.calls.map(([{ payload }]) => payload)
            .filter((payload) => Value.Check(PlayPlansTask, payload))
    /** Lets time pass, and runs each task that falls due the way the queue does. */
    const pass = async (milliseconds: number) => {
        const from = Date.now()
        vi.advanceTimersByTime(milliseconds)
        for (const task of planTasks()) {
            if (task.dueAt > from && task.dueAt <= Date.now()) await service.playDuePlans(task)
        }
    }
    const planOf = (playerId: string) =>
        host.plans
            .documents()
            .get(playerId)
            ?.steps.map(({ id }) => id)
    const standing = (playerId: string) => {
        const state = host.state()
        return isPavingGameState(state) ? state.plans[playerId] : undefined
    }
    const played = () => host.actions().map(({ id, type }) => (type === 'endPlan' ? type : id))
    const plansTold = () =>
        vi
            .mocked(notifications.sendNotification)
            .mock.calls.map(([sent]) => sent)
            .filter(
                ({ notification: { type, action } }) =>
                    type === NotificationCategory.Replay && action === ReplayNotificationAction.Plan
            )
    return {
        ...host,
        ...reminders,
        play,
        startPlan,
        startPlanLate,
        edit,
        playOwn,
        load,
        open,
        handOver,
        planTasks,
        pass,
        planOf,
        standing,
        played,
        plansTold
    }
}

describe('a plan kept by the host', () => {
    it('starts with the Action that lets its Player plan, and is told to nobody else', async () => {
        const host = createHost()

        const result = await host.startPlan('p2', pave('a', 'p2'))

        const plan = { playerId: 'p2', revision: 1, steps: [{ id: 'p2-a' }] }
        expect(result.plan).toMatchObject(plan)
        expect(host.plansTold()).toMatchObject([
            { topics: [userTopic('p2')], notification: { data: { plan } } }
        ])
        expect((await host.load('p2'))?.plan).toMatchObject(plan)
        expect((await host.load('p1'))?.plan).toBeUndefined()
        expect(host.planTasks()).toEqual([])
    })

    it('starts although another Player has undone and played on since it was sent', async () => {
        const host = createHost()
        await host.play(pave('x', 'p1'))
        const arrive = host.startPlanLate('p2', pave('a', 'p2'))
        await host.undo('p1-x', 'p1')
        await host.play(pave('w', 'p1'))

        await arrive()

        expect(host.played()).toEqual(['p1-w', 'p2-plan'])
        expect(host.planOf('p2')).toEqual(['p2-a'])
    })

    it('is refused with its first Action once the round it was made in was undone', async () => {
        const host = createHost()
        for (const playerId of ['p1', 'p2', 'p3']) await host.play(done(playerId))
        const send = host.startPlanLate('p2', pave('a', 'p2', 2))
        await host.undo('p1-done', 'p1')
        await host.play({ ...done('p1'), id: 'p1-done-again' })

        await expect(send()).rejects.toThrow(RacedActionError)
        expect(host.planOf('p2')).toBeUndefined()
    })

    it('is played a minute after its window opens, and the turn is handed back', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'), pave('d', 'p2'))

        await host.play(done('p1'))
        expect(host.planTasks()).toEqual([
            { gameId: host.game.id, dueAt: Date.now() + PLAN_DELAY_MS }
        ])

        await host.pass(PLAN_DELAY_MS - 1)
        expect(host.played()).toEqual(['p2-plan', 'p1-done'])
        await host.pass(1)
        expect(host.played()).toEqual(['p2-plan', 'p1-done', 'p2-a', 'p2-d', 'endPlan'])
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
        expect(host.planOf('p2')).toEqual([])
        expect(host.store.addActionsToGame).toHaveBeenCalledTimes(3)
        expect(host.planTasks()).toHaveLength(1)
    })

    it('waits again when its window closes, and gets a new minute when it opens again', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS / 2)

        await host.undo('p1-done', 'p1')
        expect(host.plans.waiting()).toEqual({ p2: {} })
        await host.play({ ...done('p1'), id: 'p1-done-again' })
        expect(host.planTasks()).toHaveLength(2)

        await host.pass(PLAN_DELAY_MS / 2)
        expect(host.played()).toEqual(['p2-plan', 'p1-done-again'])
        await host.pass(PLAN_DELAY_MS / 2)
        expect(host.played()).toEqual(['p2-plan', 'p1-done-again', 'p2-a', 'endPlan'])
    })

    it('keeps its time while others play on', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS / 2)

        await host.play(pave('e', 'p3'))

        expect(host.planTasks()).toHaveLength(1)
        await host.pass(PLAN_DELAY_MS / 2)
        expect(host.played()).toContain('p2-a')
    })

    it('shares one task and one write with another that is freed by the same move', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.startPlan('p3', pave('b', 'p3'), done('p3'))

        await host.play(done('p1'))
        expect(host.planTasks()).toHaveLength(1)
        await host.pass(PLAN_DELAY_MS)

        expect(host.played().slice(3)).toEqual(['p2-a', 'endPlan', 'p3-b', 'p3-done'])
        expect(host.store.addActionsToGame).toHaveBeenCalledTimes(4)
    })

    it('goes on at once from what another plan has just done', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('c', 'p2'))
        await host.startPlan('p3', pave('a', 'p3'), done('p3'))

        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)

        expect(host.played().slice(3)).toEqual(['p3-a', 'p3-done', 'p2-c', 'endPlan'])
        expect(host.planTasks()).toHaveLength(1)
    })

    it('hands back an Action that no longer works a minute later, with the rest', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('d', 'p2'), pave('a', 'p2'))
        await host.edit('p2', 1, [pave('a', 'p2'), pave('e', 'p2')])

        await host.play(pave('a', 'p1'))
        await host.pass(PLAN_DELAY_MS)

        expect(host.played()).toEqual(['p2-plan', 'p1-a', 'endPlan'])
        expect(host.actions().at(-1)).toMatchObject({ failed: true })
        expect(host.planOf('p2')).toEqual(['p2-a', 'p2-e'])
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
    })

    it('leaves a minute to take back what spoils the Action after the ones it plays', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'), pave('d', 'p2'))
        await host.play(pave('d', 'p1'))
        await host.play(done('p1'))

        await host.pass(PLAN_DELAY_MS)
        expect(host.played()).toEqual(['p2-plan', 'p1-d', 'p1-done', 'p2-a'])
        await host.pass(PLAN_DELAY_MS)

        expect(host.played().at(-1)).toBe('endPlan')
        expect(host.planOf('p2')).toEqual(['p2-d'])
    })

    it('has a minute from the move that spoils it, which taking that back ends', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('d', 'p2'), pave('e', 'p2'))
        await host.pass(PLAN_DELAY_MS / 2)
        await host.play(pave('d', 'p1'))
        expect(host.planTasks()).toHaveLength(2)

        await host.pass(PLAN_DELAY_MS / 2)
        expect(host.played()).toEqual(['p2-plan', 'p1-d'])
        await host.undo('p1-d', 'p1')
        await host.pass(PLAN_DELAY_MS)

        expect(host.played()).toEqual(['p2-plan', 'p2-d', 'p2-e', 'endPlan'])
    })

    it('costs a move one read for each Player who waits, and nothing without plans', async () => {
        const host = createHost()
        await host.play(pave('d', 'p1'))
        expect(host.plans.reads()).toEqual([])
        await host.startPlan('p2', pave('a', 'p2'))
        const { length } = host.plans.reads()

        await host.play(pave('e', 'p1'))

        expect(host.plans.reads().slice(length)).toEqual(['p2'])
        expect(host.plansTold()).toHaveLength(1)
    })

    it('costs a move nothing as long as it is for later in the game', async () => {
        const host = createHost({ late: ['p2'] })
        await host.startPlan('p2', pave('d', 'p2'))
        const { length } = host.plans.reads()

        await host.play(done('p1'))

        expect(host.plans.reads()).toHaveLength(length)
        expect(host.plans.waiting()).toEqual({ p2: {} })
        expect(host.planTasks()).toEqual([])
    })

    it('has a task that finds nothing leave everything as it is', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))

        await host.service.playDuePlans({ gameId: host.game.id, dueAt: Date.now() })

        expect(host.played()).toEqual(['p2-plan'])
    })
})

describe('the task that plays plans', () => {
    async function dueHost() {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.play(done('p1'))
        const [task] = host.planTasks()
        assertExists(task)
        vi.advanceTimersByTime(PLAN_DELAY_MS)
        return { ...host, run: () => host.service.playDuePlans(task) }
    }

    it('fails for the queue to run it again when nothing could be written', async () => {
        const host = await dueHost()
        vi.mocked(host.store.addActionsToGame).mockRejectedValueOnce(new Error('no storage'))

        await expect(host.run()).rejects.toThrow('no storage')
        expect(host.planOf('p2')).toEqual(['p2-a'])

        await host.run()
        expect(host.played()).toContain('p2-a')
    })

    it('changes nothing more when it runs twice', async () => {
        const host = await dueHost()
        await host.run()
        const played = host.played()

        await host.run()

        expect(host.played()).toEqual(played)
    })

    it('builds on whatever else was written at the same moment', async () => {
        const host = await dueHost()
        const { readGameData } = host.store
        vi.spyOn(host.store, 'readGameData').mockImplementationOnce(async (gameId, read) => {
            const read1 = await readGameData.call(host.store, gameId, read)
            await host.play(pave('e', 'p3'))
            return read1
        })

        await host.run()

        expect(host.played()).toEqual(['p2-plan', 'p1-done', 'p3-e', 'p2-a', 'endPlan'])
    })

    it('leaves out what its Player has taken out of the plan in the meantime', async () => {
        const host = await dueHost()
        const { readGameData } = host.store
        vi.spyOn(host.store, 'readGameData').mockImplementationOnce(async (gameId, read) => {
            const read1 = await readGameData.call(host.store, gameId, read)
            await host.edit('p2', 1, [pave('d', 'p2')])
            return read1
        })

        await host.run()

        expect(host.played()).toEqual(['p2-plan', 'p1-done', 'p2-d', 'endPlan'])
    })

    it('that went missing is replaced when somebody opens the Game, once a minute', async () => {
        const host = await dueHost()
        const names = () =>
            vi
                .mocked(host.tasks.createPushTask)
                .mock.calls.map(([{ uniqueName }]) => uniqueName)
                .filter((name) => name?.startsWith('play-plans-'))
        await host.open('p3')
        expect(names()).toHaveLength(1)

        vi.advanceTimersByTime(PLAN_DELAY_MS + 1)
        await host.open('p3')
        await host.open('p1')

        expect(names()).toHaveLength(3)
        expect(new Set(names()).size).toBe(2)
        await host.run()
        expect(host.played()).toContain('p2-a')
    })

    it('hands back a plan another plan spoils a minute after that', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('c', 'p2'), pave('d', 'p2'))
        await host.startPlan('p3', pave('a', 'p3'), pave('d', 'p3'), done('p3'))
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)
        expect(host.played().slice(3)).toEqual(['p3-a', 'p3-d', 'p3-done', 'p2-c'])
        expect(host.plans.waiting()).toEqual({
            p2: { dueAt: Date.now() + PLAN_DELAY_MS, fails: true }
        })

        await host.playOwn('p2')
        expect(host.standing('p2')).toBe(PlanStanding.Waits)
        await host.pass(PLAN_DELAY_MS)

        expect(host.actions().at(-1)).toMatchObject({ type: 'endPlan', failed: true })
        expect(host.planOf('p2')).toEqual(['p2-d'])
    })

    it('leaves the others to their own minute when a Player plays their plan themselves', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('c', 'p2'))
        await host.startPlan('p3', pave('a', 'p3'), done('p3'))
        await host.play(done('p1'))

        await host.playOwn('p3')

        expect(host.plansTold().at(-1)).toMatchObject({
            topics: [userTopic('p3')],
            notification: { data: { plan: { playerId: 'p3', steps: [] } } }
        })
        expect(host.played().slice(3)).toEqual(['p3-a', 'p3-done'])
        expect(host.standing('p2')).toBe(PlanStanding.Waits)
        await host.pass(PLAN_DELAY_MS)
        expect(host.played().slice(5)).toEqual(['p2-c', 'endPlan'])
    })
})

describe('an undo vote', () => {
    async function votingHost() {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'), pave('d', 'p2'))
        await host.play(pave('e', 'p1'))
        await host.play(done('p1'))
        const { service, game } = host
        const vote = async (targetActionId: string, by: string) =>
            service.openUndoVote({
                definition,
                gameId: game.id,
                targetActionId,
                user: syntheticUser(by)
            })
        const approve = async (by: string) => {
            assertExists(host.game.vote)
            return service.approveVote({
                definition,
                gameId: game.id,
                voteId: host.game.vote.id,
                user: syntheticUser(by),
                capturesReplay: true
            })
        }
        const withdraw = async (by: string) => {
            assertExists(host.game.vote)
            const user = syntheticUser(by)
            return service.withdrawVote({ gameId: game.id, voteId: host.game.vote.id, user })
        }
        return { ...host, vote, approve, withdraw }
    }

    it('holds the plans up, and gives them their minute again when it changes nothing', async () => {
        const host = await votingHost()
        await host.vote('p1-e', 'p3')
        await host.pass(PLAN_DELAY_MS)
        expect(host.played()).toEqual(['p2-plan', 'p1-e', 'p1-done'])
        await host.playOwn('p2')
        expect(host.played()).toHaveLength(3)

        await host.withdraw('p3')
        await host.pass(PLAN_DELAY_MS)

        expect(host.played().slice(3)).toEqual(['p2-a', 'p2-d', 'endPlan'])
    })

    it('gives others their minute again when it leaves their window open', async () => {
        const host = await votingHost()
        await host.play(pave('g', 'p3'))
        await host.vote('p3-g', 'p1')
        await host.pass(PLAN_DELAY_MS)
        await host.approve('p2')
        await host.approve('p3')
        expect(host.played()).toEqual(['p2-plan', 'p1-e', 'p1-done'])

        await host.pass(PLAN_DELAY_MS)

        expect(host.played().slice(3)).toEqual(['p2-a', 'p2-d', 'endPlan'])
    })

    it('leaves a plan that waits where it was, for its window is closed again', async () => {
        const host = await votingHost()
        await host.vote('p1-e', 'p3')
        await host.approve('p1')
        await host.approve('p2')

        expect(host.played()).toEqual(['p2-plan'])
        expect(host.planOf('p2')).toEqual(['p2-a', 'p2-d'])
        expect(host.plans.waiting()).toEqual({ p2: {} })
        expect(host.replay.documents().get('p1')?.replay).toHaveLength(2)
    })

    it('ends a plan it takes back the start of, which is no move to replay', async () => {
        const host = await votingHost()
        await host.vote('p2-plan', 'p3')
        await host.approve('p1')
        await host.approve('p2')

        expect(host.played()).toEqual(['p1-e', 'p1-done'])
        expect(host.planOf('p2')).toEqual([])
        expect(host.plans.waiting()).toEqual({})
        expect(host.replay.documents().get('p2')).toBeUndefined()
        expect((await host.load('p2'))?.plan).toBeUndefined()
    })
})

describe('a plan that was handed back', () => {
    const spoiled = async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'), pave('b', 'p2'))
        await host.play(pave('z', 'p3'))
        await host.play(pave('a', 'p1'))
        await host.pass(PLAN_DELAY_MS)
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
        return host
    }

    it('waits again once an Undo has mended it, and is played', async () => {
        const host = await spoiled()
        await host.undo('p1-a', 'p1')
        expect(host.played()).toEqual(['p2-plan', 'p3-z'])
        expect(host.standing('p2')).toBe(PlanStanding.Waits)
        expect(host.planOf('p2')).toEqual(['p2-a', 'p2-b'])

        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)
        expect(host.played()).toEqual(['p2-plan', 'p3-z', 'p1-done', 'p2-a', 'p2-b', 'endPlan'])
    })

    it('stays with its Player where the Undo mends nothing', async () => {
        const host = await spoiled()
        await host.undo('p3-z', 'p3')
        expect(host.played()).toEqual(['p2-plan', 'p1-a', 'endPlan'])
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
    })

    it('stays with its Player once they have emptied it', async () => {
        const host = await spoiled()
        const { revision = 0 } = host.plans.documents().get('p2') ?? {}
        await host.edit('p2', revision, [])
        expect(host.planOf('p2')).toEqual([])
        await host.undo('p3-z', 'p3')
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
    })

    it('stays with whoever keeps it on an Undo of their own, whatever became of the others', async () => {
        const host = createHost()
        await host.play(pave('x', 'p2'))
        await host.startPlan('p2', pave('a', 'p2'))
        await host.startPlan('p3', pave('a', 'p3'))
        await host.play(pave('a', 'p1'))
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)
        const failures = host.actions().filter(({ type }) => type === 'endPlan')
        expect(failures.map(({ playerId }) => playerId)).toEqual(['p2', 'p3'])

        const kept = ['p2-plan', failures[0].id]
        await host.undo('p2-x', 'p2', true, { keptActionIds: kept })
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
        expect(host.standing('p3')).toBe(PlanStanding.CalledBack)
    })

    it('stays with its Player once they have gone on themselves', async () => {
        const host = await spoiled()
        await host.play(pave('d', 'p2'))
        await host.undo('p1-a', 'p1')
        expect(host.played()).toEqual(['p2-plan', 'p3-z', 'endPlan', 'p2-d'])
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
    })
})

describe('an Undo that others have built on', () => {
    const builtOn = async () => {
        const host = createHost()
        await host.play(done('p1'))
        await host.play(pave('d', 'p3'))
        await host.play(pave('a', 'p2'))
        await host.play(pave('e', 'p2'))
        return host
    }

    it('is refused to its Player, who can ask for a vote', async () => {
        const host = await builtOn()
        await expect(host.undo('p1-done', 'p1')).rejects.toThrow('no longer be possible')

        const target = { definition, gameId: host.game.id, targetActionId: 'p1-done' }
        const user = syntheticUser('p1')
        expect(await host.service.previewUndoVote({ ...target, user })).toMatchObject({
            affectedPlayerIds: ['p1', 'p2'],
            ownUndoReaches: false
        })
        await host.service.openUndoVote({ ...target, user })
        const voteId = host.game.vote?.id
        assertExists(voteId, 'The vote is open')
        for (const id of ['p2', 'p3']) {
            const vote = { definition, gameId: host.game.id, voteId, user: syntheticUser(id) }
            await host.service.approveVote({ ...vote, capturesReplay: true })
        }
        expect(host.played()).toEqual(['p3-d'])
        expect(host.game.vote).toBeUndefined()
        expect(host.replay.metadata().holders).toMatchObject({
            p1: { replay: {} },
            p2: { replay: {} }
        })
    })

    it('takes back what cannot stand without it for an administrator', async () => {
        const host = await builtOn()
        await host.undo('p1-done', { ...syntheticUser('admin'), roles: [Role.User, Role.Admin] })
        expect(host.played()).toEqual(['p3-d'])
    })
})

describe('an Undo that keeps later Actions', () => {
    const planned = async () => {
        const host = createHost()
        await host.play(pave('x', 'p2'))
        await host.startPlan('p2', pave('a', 'p2'))
        await host.play(pave('y', 'p2'))
        return host
    }

    it('leaves the plan alone that began in between', async () => {
        const host = await planned()
        await host.undo('p2-x', 'p2', true, { keptActionIds: ['p2-plan', 'p2-y'] })
        expect(host.played()).toEqual(['p2-plan', 'p2-y'])
        expect(host.planOf('p2')).toEqual(['p2-a'])
        expect(host.standing('p2')).toBe('waits')
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)
        expect(host.played().slice(2)).toEqual(['p1-done', 'p2-a', 'endPlan'])
    })

    it('takes the plan back with its start', async () => {
        const host = await planned()
        await host.undo('p2-x', 'p2', true, { keptActionIds: ['p2-y'] })
        expect(host.played()).toEqual(['p2-y'])
        expect(host.planOf('p2')).toEqual([])
    })

    it('takes planned Actions out of the plan with the same write', async () => {
        const host = await planned()
        await host.edit('p2', 1, [pave('a', 'p2'), pave('b', 'p2')])
        const { plan } = await host.undo('p2-x', 'p2', true, {
            keptActionIds: ['p2-plan', 'p2-y', 'p2-b'],
            undoneStepIds: ['p2-a']
        })
        expect(plan).toMatchObject({ revision: 3, steps: [{ id: 'p2-b' }] })
        expect(host.planOf('p2')).toEqual(['p2-b'])
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)
        expect(host.played().slice(2)).toEqual(['p1-done', 'p2-b', 'endPlan'])
    })

    it('makes a plan due by what is left of it', async () => {
        const host = await planned()
        await host.edit('p2', 1, [pave('c', 'p2'), pave('z', 'p2')])
        await host.play(done('p1'))
        expect(host.planTasks()).toEqual([])
        await host.undo('p2-x', 'p2', true, {
            keptActionIds: ['p2-plan', 'p2-y', 'p2-z'],
            undoneStepIds: ['p2-c']
        })
        expect(host.planTasks()).toHaveLength(1)
        await host.pass(PLAN_DELAY_MS)
        expect(host.planOf('p2')).toEqual([])
        expect(host.played().slice(-2)).toEqual(['p2-z', 'endPlan'])
    })

    it('keeps a planned Action that has been played meanwhile', async () => {
        const host = await planned()
        await host.edit('p2', 1, [pave('a', 'p2'), pave('c', 'p2')])
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)
        expect(host.played()).toContain('p2-a')
        await host.undo('p2-x', 'p2', true, {
            keptActionIds: ['p2-plan', 'p2-y', 'p2-a', 'p2-c']
        })
        expect(host.played()).toEqual(['p2-plan', 'p2-y', 'p1-done', 'p2-a'])
        expect(host.planOf('p2')).toEqual(['p2-c'])
    })

    it('is refused as a whole when one of them is no longer possible', async () => {
        const host = await planned()
        await host.play(done('p1'))
        await host.pass(PLAN_DELAY_MS)
        const before = host.played()
        const [, start, , , , end] = host.actions()
        expect([start.type, end.type]).toEqual(['planAhead', 'endPlan'])
        const undo = host.undo(start.id, 'p2', true, { keptActionIds: [end.id] })
        await expect(undo).rejects.toThrow('A later action would no longer be possible')
        expect(host.played()).toEqual(before)
    })
})

describe('a change to a plan', () => {
    it('leaves the Game alone as long as the next Action stays', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))

        const { plan, conflict } = await host.edit('p2', 1, [pave('a', 'p2'), pave('d', 'p2')])

        expect(conflict).toBe(false)
        expect(plan).toMatchObject({ revision: 2, steps: [{ id: 'p2-a' }, { id: 'p2-d' }] })
        expect(host.plansTold()).toHaveLength(2)
        expect(host.planTasks()).toEqual([])
    })

    it('sets a time when its new next Action can be played', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))

        await host.edit('p2', 1, [pave('d', 'p2')])
        await host.pass(PLAN_DELAY_MS)

        expect(host.played()).toEqual(['p2-plan', 'p2-d', 'endPlan'])
    })

    it('is refused when it was made to an older plan', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.edit('p2', 1, [pave('b', 'p2')])

        const { plan, conflict } = await host.edit('p2', 1, [])

        expect(conflict).toBe(true)
        expect(plan).toMatchObject({ revision: 2, steps: [{ id: 'p2-b' }] })
    })

    it('holds only so many Actions', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        const steps = Array.from({ length: MAX_PLAN_LENGTH + 1 }, (_, i) => pave(`f${i}`, 'p2'))

        await expect(host.edit('p2', 1, steps)).rejects.toThrow('too long')
        const { plan } = await host.edit('p2', 1, steps.slice(1))

        expect(plan.steps).toHaveLength(MAX_PLAN_LENGTH)
    })

    it('holds only its own Player’s Actions, of the types that can be planned', async () => {
        const host = createHost()
        const theirs = host.startPlan('p2', pave('a', 'p3'))
        await expect(theirs).rejects.toThrow('own Player')
        expect(host.played()).toEqual([])
        await host.startPlan('p2', pave('a', 'p2'))
        const start = { ...done('p2'), id: 'again', type: 'planAhead' }

        await expect(host.edit('p2', 1, [start])).rejects.toThrow('cannot be planned')
        expect(host.planOf('p2')).toEqual(['p2-a'])
    })
})

describe('a seat that is handed over', () => {
    it('gives the turn to its new holder, without the plan that was made there', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        host.forgetReminders()

        await host.handOver('p2', 'successor')

        expect(host.played()).toEqual(['p2-plan', 'endPlan'])
        expect(host.standing('p2')).toBe(PlanStanding.CalledBack)
        expect(new Set(host.reminders().map(({ userId }) => userId))).toEqual(
            new Set(['successor'])
        )
        expect((await host.load('successor'))?.plan).toMatchObject({ steps: [] })
    })

    it('has its new holder plan on from an empty plan', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.edit('p2', 1, [pave('a', 'p2'), pave('b', 'p2')])
        await host.handOver('p2', 'successor')
        const plan = (await host.load('successor'))?.plan
        assertExists(plan)

        const late = await host.edit('successor', plan.revision - 1, [pave('b', 'p2')])
        expect(late).toMatchObject({ conflict: true, plan: { steps: [] } })
        const { conflict } = await host.edit('successor', plan.revision, [pave('b', 'p2')])

        expect(conflict).toBe(false)
        expect(host.plans.documents().get('p2')).toMatchObject({ userId: 'successor' })
        expect(host.planOf('p2')).toEqual(['p2-b'])
    })

    it('gives the others their minute again with the undo vote that it ends', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.play(pave('e', 'p1'))
        await host.play(done('p1'))
        await host.service.openUndoVote({
            definition,
            gameId: host.game.id,
            targetActionId: 'p1-e',
            user: syntheticUser('p3')
        })
        await host.pass(PLAN_DELAY_MS)
        expect(host.played()).not.toContain('p2-a')

        await host.handOver('p3', 'successor')
        await host.pass(PLAN_DELAY_MS)

        expect(host.played()).toContain('p2-a')
    })
})

describe('Redo beside a plan', () => {
    const lists = (host: ReturnType<typeof createHost>) => {
        const ids = (entries?: { recorded: GameAction }[]) =>
            entries?.map(({ recorded: { id } }) => id)
        const held = host.replay.documents().get('p2')
        return { redo: ids(held?.redo), replay: ids(held?.replay) }
    }

    it('goes on when the host ends the plan, which is no move of its Player', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('d', 'p2'))
        await host.edit('p2', 1, [])
        await host.play(pave('e', 'p2'))
        await host.play(pave('f', 'p2'))
        for (const id of ['p2-f', 'p2-e']) await host.undo(id, 'p2', true)
        expect(lists(host).redo).toEqual(['p2-e', 'p2-f'])

        await host.play({ ...pave('e', 'p2'), id: 'again' }, 'p2-e')
        await host.pass(PLAN_DELAY_MS)

        expect(host.played().at(-1)).toBe('endPlan')
        expect(lists(host).redo).toEqual(['p2-f'])
    })

    describe('of what was undone from under it', () => {
        const undoneUnder = async (...plan: GameAction[]) => {
            const host = createHost()
            await host.play(pave('x', 'p2'))
            await host.play(pave('w', 'p2'))
            await host.startPlan('p2', ...plan)
            await host.undo('p2-x', 'p2', true, { keptActionIds: ['p2-plan'] })
            expect(lists(host).redo).toEqual(['p2-x', 'p2-w'])
            await host.play(done('p1'))
            return host
        }

        it('goes on when the host plays a planned Action', async () => {
            const host = await undoneUnder(pave('a', 'p2'), pave('b', 'p2'))
            await host.playOwn('p2')
            expect(host.played()).toEqual(['p2-plan', 'p1-done', 'p2-a', 'p2-b', 'endPlan'])
            expect(lists(host)).toEqual({ redo: ['p2-x', 'p2-w'], replay: undefined })

            await host.play({ ...pave('x', 'p2'), id: 'again' }, 'p2-x')
            expect(lists(host)).toEqual({ redo: ['p2-w'], replay: undefined })
        })

        it('becomes a Replay when the plan finishes the turn', async () => {
            const host = await undoneUnder(pave('a', 'p2'), done('p2'))
            await host.playOwn('p2')
            expect(host.played().at(-1)).toBe('p2-done')
            expect(lists(host)).toEqual({ redo: undefined, replay: ['p2-x', 'p2-w'] })
        })
    })
})

describe('a turn reminder', () => {
    it('goes to a planner once their plan is played, if there is still something to do', async () => {
        const host = createHost()
        await host.startPlan('p2', pave('a', 'p2'))
        await host.startPlan('p3', pave('b', 'p3'), done('p3'))
        host.forgetReminders()

        await host.play(done('p1'))
        expect(host.reminders()).toEqual([])
        await host.pass(PLAN_DELAY_MS)

        expect(host.reminders().map(({ userId }) => userId)).toEqual(['p2'])
    })
})
