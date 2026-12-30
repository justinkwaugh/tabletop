import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import {
    NotificationCategory,
    PlayerVoteKind,
    ReplayNotificationAction,
    type GameAction,
    type UndoVote
} from '@tabletop/common'
import { NotificationChannel, NotificationEventType } from '../services/notificationService.js'
import { note, step, tally } from '@tabletop/common/test-fixtures/note-game'
import { HarnessGameService } from '../harness/harnessGameService.svelte.js'
import { NoteHost, hostedSession } from './tests/noteHost.fixture.js'
import {
    ReplayNoteHost,
    ReplayNoteRemote,
    replayHostedSession
} from './tests/replayNoteHost.fixture.js'
import { settle } from './tests/privateHandSession.fixture.js'
import type { ReplayPlan } from './gameRedo.js'

afterEach(() => vi.restoreAllMocks())

const types = (actions: readonly GameAction[]) => actions.map((action) => action.type)

async function hostedViewer(
    viewer: Parameters<typeof hostedSession>[1],
    prepare: (host: NoteHost) => void = () => {}
) {
    const host = new NoteHost()
    prepare(host)
    const { session, dispose } = hostedSession(host, viewer)
    await settle(session)
    async function synchronize() {
        await session.retrySynchronization()
        await settle(session)
    }
    return {
        host,
        session,
        dispose,
        gameId: host.game.id,
        async arrives(action: GameAction) {
            host.apply(action)
            await synchronize()
        },
        async isUndoneByAnother(actionId: string) {
            host.undo(actionId)
            await synchronize()
        }
    }
}

function hostedPlayer(playerId: string, prepare?: (host: NoteHost) => void) {
    return hostedViewer({ playerId }, prepare)
}

describe('A hosted Player who undid their Action', () => {
    it('redoes it as a new Action', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            expect(session.redoableAction).toBeUndefined()

            await session.undo()
            await settle(session)
            expect(host.actions).toEqual([])
            expect(session.redoableAction?.type).toBe('step')
            expect(session.undoableAction).toBeUndefined()

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['step'])
            expect(host.actions[0].id).not.toBe('s1')
            expect(session.gameState.steps).toEqual(['p1'])
            expect(session.gameState.actionChecksum).toBe(host.state.actionChecksum)
            expect(session.redoableAction).toBeUndefined()
            expect(session.undoableAction?.id).toBe(host.actions[0].id)
        } finally {
            dispose()
        }
    })

    it('redoes several undone Actions in the order they were made', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)
            await session.undo()
            await settle(session)
            expect(host.actions).toEqual([])

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['tally'])
            expect(session.redoableAction?.type).toBe('step')

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['tally', 'step'])
            expect(session.redoableAction).toBeUndefined()
            expect(session.gameState.actionChecksum).toBe(host.state.actionChecksum)
        } finally {
            dispose()
        }
    })

    it('can still redo after another Player’s standing declaration', async () => {
        const { host, session, gameId, arrives, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)

            await arrives(note('n1', gameId, 'p2', 'waiting'))
            expect(session.redoableAction?.type).toBe('step')

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['note', 'step'])
            expect(session.gameState.actionChecksum).toBe(host.state.actionChecksum)
        } finally {
            dispose()
        }
    })

    it('can still redo after another Player replaces a declaration that stood before', async () => {
        const { host, session, gameId, arrives, dispose } = await hostedPlayer('p1', (host) => {
            host.apply(note('n0', host.game.id, 'p2', 'first'))
        })
        try {
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)

            await arrives({ ...note('n1', gameId, 'p2', 'second'), supersedesActionId: 'n0' })
            expect(host.actions.map((action) => action.id)).toEqual(['n1'])
            expect(session.redoableAction?.type).toBe('step')

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['note', 'step'])
            expect(session.gameState.actionChecksum).toBe(host.state.actionChecksum)
        } finally {
            dispose()
        }
    })

    it('cannot redo after another Player’s sequenced Action, even once it is undone', async () => {
        const { host, session, gameId, arrives, isUndoneByAnother, dispose } =
            await hostedPlayer('p1')
        try {
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)

            await arrives(tally('t1', gameId, 'p2'))
            expect(session.redoableAction).toBeUndefined()

            await isUndoneByAnother('t1')
            expect(host.actions).toEqual([])
            expect(session.actions).toEqual([])
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('cannot redo once the history they undid to is undone', async () => {
        const { session, gameId, isUndoneByAnother, dispose } = await hostedPlayer('p2', (host) => {
            host.apply(step('s1', host.game.id, 'p1'))
        })
        try {
            await session.applyAction(step('s2', gameId, 'p2'))
            await settle(session)
            await session.undo()
            await settle(session)
            expect(session.redoableAction?.type).toBe('step')

            await isUndoneByAnother('s1')
            expect(session.actions).toEqual([])
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('redoes one Action per press after one Undo took back several', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)

            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            expect(host.actions).toEqual([])

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['tally'])

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['tally', 'step'])
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('can still redo once a redone Action is rejected', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            vi.spyOn(console, 'log').mockImplementation(() => {})
            vi.spyOn(host, 'apply').mockImplementationOnce(() => {
                throw Error('rejected')
            })

            await session.redo()
            await settle(session)
            expect(host.actions).toEqual([])
            expect(session.actions).toEqual([])
            expect(session.redoableAction?.type).toBe('tally')

            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['tally'])
            expect(session.redoableAction?.type).toBe('step')
        } finally {
            dispose()
        }
    })

    it('cannot redo while an undo vote waits on them', async () => {
        const held = $state<{ vote: UndoVote | undefined }>({ vote: undefined })
        vi.spyOn(HarnessGameService.prototype, 'getPlayerVote').mockImplementation(() => held.vote)
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)
            held.vote = {
                id: 'v',
                kind: PlayerVoteKind.Undo,
                initiatorPlayerId: 'p2',
                targetActionId: 's0',
                targetActionIndex: 0,
                approvingPlayerIds: ['p2']
            }
            flushSync()
            expect(session.heldUpByUndoVote).toBe(true)

            await session.redo()
            await settle(session)
            expect(host.actions).toEqual([])
            expect(session.redoableAction?.type).toBe('step')

            held.vote = undefined
            flushSync()
            await session.redo()
            await settle(session)
            expect(types(host.actions)).toEqual(['step'])
        } finally {
            dispose()
        }
    })

    it('cannot redo once they act again', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)
            expect(session.redoableAction?.type).toBe('step')

            await session.applyAction(note('n1', gameId, 'p1', 'thinking'))
            await settle(session)
            expect(types(host.actions)).toEqual(['note'])
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('redoes for the Player an Administrator acts for', async () => {
        const { host, session, gameId, dispose } = await hostedViewer('admin')
        try {
            expect(session.myPlayer?.id).toBe('p1')
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)
            expect(session.redoableAction?.playerId).toBe('p1')

            await session.redo()
            await settle(session)
            expect(host.actions.map((action) => [action.type, action.playerId])).toEqual([
                ['step', 'p1']
            ])
        } finally {
            dispose()
        }
    })

    it('keeps the Action to redo while History View is open', async () => {
        const { session, gameId, dispose } = await hostedPlayer('p2', (host) => {
            host.apply(step('s1', host.game.id, 'p1'))
        })
        try {
            await session.applyAction(step('s2', gameId, 'p2'))
            await settle(session)
            await session.undo()
            await settle(session)

            await session.history.goToBeginning()
            await settle(session)
            expect(session.redoableAction).toBeUndefined()

            await session.history.goToEnd()
            await settle(session)
            expect(session.redoableAction?.type).toBe('step')
        } finally {
            dispose()
        }
    })
})

describe('A hosted Player who diverges after undoing several Actions', () => {
    it('replays through a chosen step in sequence', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)

            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            expect(session.redoableAction?.type).toBe('tally')
            expect(session.replayPlan).toBeUndefined()

            await session.applyAction(note('n1', gameId, 'p1', 'adjusted'))
            await settle(session)
            expect(session.redoableAction).toBeUndefined()
            expect(session.replayPlan?.runnableCount).toBe(3)
            expect(session.replayPlan?.steps.map((item) => item.action.type)).toEqual([
                'tally',
                'tally',
                'step'
            ])

            session.dismissReplayAction(session.replayPlan!.steps[0].id)
            expect(session.replayPlan?.steps.map((item) => item.action.type)).toEqual([
                'tally',
                'step'
            ])

            await session.replayThrough(1)
            await settle(session)
            expect(types(host.actions)).toEqual(['note', 'tally', 'step'])
            expect(session.replayPlan).toBeUndefined()
            expect(session.gameState.actionChecksum).toBe(host.state.actionChecksum)
        } finally {
            dispose()
        }
    })

    it('keeps the replay tail when a misclicked diverging Action is undone and replaced', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)

            await session.undoCommittedAction(session.actions[0])
            await settle(session)

            await session.applyAction(tally('t-wrong', gameId, 'p1'))
            await settle(session)
            expect(session.replayPlan?.runnableCount).toBe(2)

            await session.undo()
            await settle(session)
            expect(session.redoableAction?.type).toBe('tally')
            expect(session.replayPlan).toBeUndefined()

            await session.applyAction(note('n2', gameId, 'p1', 'right'))
            await settle(session)
            expect(session.redoableAction).toBeUndefined()
            expect(session.replayPlan?.runnableCount).toBe(2)

            await session.replayThrough(1)
            await settle(session)
            expect(types(host.actions)).toEqual(['note', 'tally', 'step'])
            expect(session.replayPlan).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('shows a disabled replay plan when nothing in the tail is runnable yet, and keeps it while another Player acts', async () => {
        const { session, gameId, arrives, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s0', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)

            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            expect(session.replayPlan?.runnableCount).toBe(1)
            session.dismissReplayAction(session.replayPlan!.steps[0].id)
            expect(session.replayPlan?.runnableCount).toBe(0)
            expect(session.replayPlan?.steps.length).toBe(1)

            await arrives(step('s2', gameId, 'p2'))
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['s0'])
        } finally {
            dispose()
        }
    })

    it('stops replaying and keeps the rejected step if the host rejects a replayed step', async () => {
        const { host, session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)

            await session.applyAction(note('n1', gameId, 'p1', 'alt'))
            await settle(session)
            expect(session.replayPlan?.runnableCount).toBe(2)

            vi.spyOn(console, 'log').mockImplementation(() => {})
            const originalApply = host.apply.bind(host)
            let calls = 0
            vi.spyOn(host, 'apply').mockImplementation((action) => {
                calls++
                if (calls === 2) throw Error('rejected')
                return originalApply(action)
            })

            await session.replayThrough(1)
            await settle(session)
            expect(types(host.actions)).toEqual(['note', 'tally'])
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['s1'])
        } finally {
            dispose()
        }
    })
})

// A Site Frontend released before the host kept lists: its API passes none of them on.
class EarlierRemote extends ReplayNoteRemote {
    readonly supportsHostReplay = false
}

async function replayHostedPlayer(
    playerId: string,
    prepare: (host: ReplayNoteHost) => void = () => {}
) {
    const host = new ReplayNoteHost()
    prepare(host)
    const { session, remote, notifications, dispose } = replayHostedSession(host, playerId)
    await settle(session)
    return {
        host,
        session,
        remote,
        notifications,
        dispose,
        gameId: host.game.id,
        async synchronize() {
            await session.retrySynchronization()
            await settle(session)
        }
    }
}

describe('A hosted Player who lists a Redo of several Actions', () => {
    async function undoneTurn() {
        const player = await hostedPlayer('p1')
        const { session, gameId } = player
        await session.applyAction(tally('t1', gameId, 'p1'))
        await settle(session)
        await session.applyAction(tally('t2', gameId, 'p1'))
        await settle(session)
        await session.applyAction(step('s1', gameId, 'p1'))
        await settle(session)
        await session.undoCommittedAction(session.actions[0])
        await settle(session)
        return player
    }

    it('lists every undone Action as a step it can redo', async () => {
        const { session, dispose } = await undoneTurn()
        try {
            expect(session.redoPlan?.steps.map((item) => item.id)).toEqual(['t1', 't2', 's1'])
            expect(session.redoPlan?.runnableCount).toBe(3)
            expect(session.replayPlan).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('offers no list for a Redo of one Action', async () => {
        const { session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)

            expect(session.redoableAction?.type).toBe('step')
            expect(session.redoPlan).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('skips a step, which leaves the rest as a Replay queue, and replays it', async () => {
        const { host, session, dispose } = await undoneTurn()
        try {
            session.replayListShown = true
            session.dismissReplayAction(session.redoPlan!.steps[0].id)

            expect(session.redoableAction).toBeUndefined()
            expect(session.replayPlan?.steps.map((item) => item.action.type)).toEqual([
                'tally',
                'step'
            ])
            expect(session.replayListShown).toBe(true)

            await session.replayThrough(1)
            await settle(session)
            expect(types(host.actions)).toEqual(['tally', 'step'])
            expect(session.replayPlan).toBeUndefined()
            expect(session.gameState.actionChecksum).toBe(host.state.actionChecksum)
        } finally {
            dispose()
        }
    })

    it('redoes through a chosen step and keeps the rest to redo', async () => {
        const { host, session, dispose } = await undoneTurn()
        try {
            session.replayListShown = true
            await session.replayThrough(1)
            await settle(session)

            expect(types(host.actions)).toEqual(['tally', 'tally'])
            expect(session.redoableAction?.type).toBe('step')
            expect(session.replayPlan).toBeUndefined()
            expect(session.redoPlan).toBeUndefined()
            expect(session.replayListShown).toBe(false)
        } finally {
            dispose()
        }
    })

    it('closes the list when History View opens', async () => {
        const { session, gameId, dispose } = await hostedPlayer('p2', (host) => {
            host.apply(step('s1', host.game.id, 'p1'))
        })
        try {
            await session.applyAction(tally('t1', gameId, 'p2'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p2'))
            await settle(session)
            await session.undoCommittedAction(session.actions[1])
            await settle(session)
            session.replayListShown = true
            expect(session.replayListShown).toBe(true)

            await session.history.goToBeginning()
            await settle(session)
            expect(session.replayListShown).toBe(false)

            await session.history.goToEnd()
            await settle(session)
            expect(session.redoPlan?.steps.map((item) => item.id)).toEqual(['t1', 't2'])
            expect(session.replayListShown).toBe(false)
        } finally {
            dispose()
        }
    })
})

describe('A session that plays every seat, after one Undo through several Players’ Actions', () => {
    async function undoneRound() {
        const viewer = await hostedViewer('admin')
        const { session, gameId } = viewer
        await session.applyAction(tally('t1', gameId, 'p1'))
        await settle(session)
        await session.applyAction(step('s1', gameId, 'p1'))
        await settle(session)
        await session.applyAction(tally('t2', gameId, 'p2'))
        await settle(session)
        await session.applyAction(step('s2', gameId, 'p2'))
        await settle(session)
        await session.undoCommittedAction(session.actions[0])
        await settle(session)
        return viewer
    }
    const played = (actions: readonly GameAction[]) =>
        actions.map((action) => `${action.type}:${action.playerId}`)

    it('lists every seat’s Actions in the order they were played, and redoes through them', async () => {
        const { host, session, dispose } = await undoneRound()
        try {
            expect(session.redoPlan?.steps.map((item) => item.id)).toEqual(['t1', 's1', 't2', 's2'])

            await session.replayThrough(3)
            await settle(session)
            expect(played(host.actions)).toEqual(['tally:p1', 'step:p1', 'tally:p2', 'step:p2'])
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('redoes them one press at a time', async () => {
        const { host, session, dispose } = await undoneRound()
        try {
            for (let press = 0; press < 4; press++) {
                await session.redo()
                await settle(session)
            }
            expect(played(host.actions)).toEqual(['tally:p1', 'step:p1', 'tally:p2', 'step:p2'])
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('replays the other seats’ Actions after one is skipped', async () => {
        const { host, session, dispose } = await undoneRound()
        try {
            session.dismissReplayAction('t1')
            expect(session.replayPlan?.steps.map((item) => [item.id, item.status])).toEqual([
                ['s1', 'runnable'],
                ['t2', 'runnable'],
                ['s2', 'runnable']
            ])

            await session.replayThrough(2)
            await settle(session)
            expect(played(host.actions)).toEqual(['step:p1', 'tally:p2', 'step:p2'])
            expect(session.replayPlan).toBeUndefined()
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })
})

describe('A session that plays every seat, holding several Players’ undone Actions', () => {
    async function undoneSteps() {
        const viewer = await hostedViewer('admin')
        const { session, gameId } = viewer
        for (const [id, playerId] of [
            ['s1', 'p1'],
            ['s2', 'p2'],
            ['s3', 'p3']
        ]) {
            await session.applyAction(step(id, gameId, playerId))
            await settle(session)
        }
        return viewer
    }
    const stepsOf = (plan: ReplayPlan | undefined) =>
        plan?.steps.map((item) => [item.id, item.status])

    it('replays the later seats’ Actions after it plays the first seat differently', async () => {
        const { host, session, gameId, dispose } = await undoneSteps()
        try {
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            await session.applyAction(tally('other', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('ends', gameId, 'p1'))
            await settle(session)

            expect(stepsOf(session.replayPlan)).toEqual([
                ['s2', 'runnable'],
                ['s3', 'runnable']
            ])
            await session.replayThrough(1)
            await settle(session)
            expect(host.actions.map((action) => `${action.type}:${action.playerId}`)).toEqual([
                'tally:p1',
                'step:p1',
                'step:p2',
                'step:p3'
            ])
            expect(session.replayPlan).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('keeps them as a queue when it plays something else for a seat that is not next', async () => {
        const { session, gameId, dispose } = await undoneSteps()
        try {
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            await session.applyAction(tally('other', gameId, 'p2'))
            await settle(session)

            expect(session.redoableAction).toBeUndefined()
            expect(stepsOf(session.replayPlan)).toEqual([
                ['s1', 'runnable'],
                ['s2', 'runnable'],
                ['s3', 'runnable']
            ])
        } finally {
            dispose()
        }
    })

    it('waits for the seat whose step was skipped before it replays the rest', async () => {
        const { session, gameId, dispose } = await undoneSteps()
        try {
            await session.applyAction(step('s4', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            session.dismissReplayAction('s1')

            expect(stepsOf(session.replayPlan)).toEqual([
                ['s2', 'pending'],
                ['s3', 'pending'],
                ['s4', 'pending']
            ])

            await session.applyAction(step('instead', gameId, 'p1'))
            await settle(session)
            expect(stepsOf(session.replayPlan)).toEqual([
                ['s2', 'runnable'],
                ['s3', 'runnable'],
                ['s4', 'runnable']
            ])
        } finally {
            dispose()
        }
    })
})

describe('A Player whose Redo and Replay lists the host keeps', () => {
    it('redoes by naming the undone Action, and takes the list the host answers with', async () => {
        const { host, session, remote, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            expect(session.redoableAction).toBeUndefined()

            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            expect(session.redoableAction?.type).toBe('tally')

            const submit = vi.spyOn(remote, 'applyAction')
            await session.redo()
            await settle(session)
            expect(submit.mock.calls[0][2]).toEqual({ kind: 'redo', undoneActionId: 't1' })
            expect(types(host.actions)).toEqual(['tally'])
            expect(session.redoableAction?.type).toBe('step')

            await session.redo()
            await settle(session)
            expect(submit.mock.calls[1][2]).toEqual({ kind: 'redo', undoneActionId: 's1' })
            expect(session.redoableAction).toBeUndefined()
            expect(host.lists.replayOf('p1')).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('opens with the lists the host loaded, so they outlast a reload', async () => {
        const first = await replayHostedPlayer('p1')
        await first.session.applyAction(tally('t1', first.gameId, 'p1'))
        await settle(first.session)
        await first.session.undo()
        await settle(first.session)
        first.dispose()

        const { session, dispose } = replayHostedSession(first.host, 'p1')
        try {
            await settle(session)
            expect(session.redoableAction?.type).toBe('tally')
        } finally {
            dispose()
        }
    })

    it('leaves the lists alone until the host says they changed', async () => {
        const { host, session, gameId, synchronize, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)

            host.apply(step('s2', gameId, 'p1'))
            await synchronize()
            expect(types(session.actions)).toEqual(['step'])
            expect(session.redoableAction?.type).toBe('tally')
        } finally {
            dispose()
        }
    })

    it('loses Redo when another Player acts, at the next synchronization', async () => {
        const { host, session, gameId, synchronize, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)

            host.submit(tally('t2', gameId, 'p2'))
            await synchronize()
            expect(session.redoableAction).toBeUndefined()
            expect(session.replayPlan).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('replays steps by naming them, sends bridges as plain Actions, and dismisses on the host', async () => {
        const { host, session, remote, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)

            await session.applyAction(note('n1', gameId, 'p1', 'adjusted'))
            await settle(session)
            expect(session.redoableAction).toBeUndefined()
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t1', 't2', 's1'])

            session.dismissReplayAction('t1')
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t2', 's1'])
            await vi.waitFor(() =>
                expect(
                    host.lists.replayOf('p1')?.replay?.remaining.map((e) => e.recorded.id)
                ).toEqual(['t2', 's1'])
            )

            const submit = vi.spyOn(remote, 'applyAction')
            await session.replayThrough(1)
            await settle(session)
            expect(submit.mock.calls.map((call) => call[2])).toEqual([
                { kind: 'replayStep', undoneActionId: 't2' },
                { kind: 'replayStep', undoneActionId: 's1' }
            ])
            expect(types(host.actions)).toEqual(['note', 'tally', 'step'])
            expect(session.replayPlan).toBeUndefined()
            expect(host.lists.replayOf('p1')).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('keeps Replay while other Players act', async () => {
        const { host, session, gameId, synchronize, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t1', 't2'])

            host.submit(step('s2', gameId, 'p2'))
            await synchronize()
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t1', 't2'])
        } finally {
            dispose()
        }
    })

    it('shows the host’s list again when a dismissal was made against a stale one', async () => {
        const { host, session, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            await session.applyAction(note('n1', gameId, 'p1', 'adjusted'))
            await settle(session)

            host.lists.edit('p1', host.lists.revisionOf('p1'), { kind: 'dismiss', actionId: 't2' })
            session.dismissReplayAction('t1')
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t2'])
            await vi.waitFor(() =>
                expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t1'])
            )
        } finally {
            dispose()
        }
    })

    it('drops an edit queued behind one the host refused', async () => {
        const { host, session, remote, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            await session.applyAction(note('n1', gameId, 'p1', 'adjusted'))
            await settle(session)
            const edit = vi.spyOn(remote, 'editReplay')

            host.lists.edit('p1', host.lists.revisionOf('p1'), { kind: 'dismiss', actionId: 't2' })
            session.dismissReplayAction('t1')
            session.clearReplay()
            expect(session.replayPlan).toBeUndefined()
            await vi.waitFor(() =>
                expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t1', 's1'])
            )

            expect(edit.mock.calls.map((call) => call[2].kind)).toEqual(['dismiss'])
            expect(host.lists.replayOf('p1')?.replay?.remaining.map((e) => e.recorded.id)).toEqual([
                't1',
                's1'
            ])
        } finally {
            dispose()
        }
    })

    it('sends each queued edit against the list the one before it left', async () => {
        const { host, session, remote, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            await session.applyAction(note('n1', gameId, 'p1', 'adjusted'))
            await settle(session)
            const edit = vi.spyOn(remote, 'editReplay')
            const shown = host.lists.revisionOf('p1')

            session.dismissReplayAction('t1')
            session.dismissReplayAction('t2')
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['s1'])
            await vi.waitFor(() =>
                expect(
                    host.lists.replayOf('p1')?.replay?.remaining.map((e) => e.recorded.id)
                ).toEqual(['s1'])
            )

            expect(edit.mock.calls.map((call) => call[1])).toEqual([shown, shown + 1])
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['s1'])
        } finally {
            dispose()
        }
    })

    it('clears Replay on the host', async () => {
        const { host, session, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)
            await session.applyAction(note('n1', gameId, 'p1', 'adjusted'))
            await settle(session)

            session.clearReplay()
            expect(session.replayPlan).toBeUndefined()
            await vi.waitFor(() => expect(host.lists.replayOf('p1')).toBeUndefined())
            expect(session.replayPlan).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('skips a step of a Redo on the host, which keeps the rest as a queue', async () => {
        const { host, session, remote, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)

            session.replayListShown = true
            const edit = vi.spyOn(remote, 'editReplay')
            session.dismissReplayAction('t1')
            expect(session.redoableAction).toBeUndefined()
            expect(session.replayPlan?.steps.map((item) => item.id)).toEqual(['t2', 's1'])
            await vi.waitFor(() => expect(host.lists.replayOf('p1')?.redo).toBeUndefined())
            expect(edit.mock.calls[0][2]).toEqual({ kind: 'dismiss', actionId: 't1' })
            expect(
                host.lists.replayOf('p1')?.replay?.remaining.map((item) => item.recorded.id)
            ).toEqual(['t2', 's1'])

            const submit = vi.spyOn(remote, 'applyAction')
            await session.replayThrough(1)
            await settle(session)
            expect(submit.mock.calls.map((call) => call[2])).toEqual([
                { kind: 'replayStep', undoneActionId: 't2' },
                { kind: 'replayStep', undoneActionId: 's1' }
            ])
            expect(types(host.actions)).toEqual(['tally', 'step'])
            expect(host.lists.replayOf('p1')).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('redoes through a chosen step by naming each undone Action, and the host keeps the Redo', async () => {
        const { host, session, remote, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.applyAction(step('s1', gameId, 'p1'))
            await settle(session)
            await session.undoCommittedAction(session.actions[0])
            await settle(session)

            const submit = vi.spyOn(remote, 'applyAction')
            await session.replayThrough(1)
            await settle(session)
            expect(submit.mock.calls.map((call) => call[2])).toEqual([
                { kind: 'redo', undoneActionId: 't1' },
                { kind: 'redo', undoneActionId: 't2' }
            ])
            expect(types(host.actions)).toEqual(['tally', 'tally'])
            expect(host.lists.replayOf('p1')?.replay).toBeUndefined()
            expect(
                host.lists.replayOf('p1')?.redo?.remaining.map((item) => item.recorded.id)
            ).toEqual(['s1'])
        } finally {
            dispose()
        }
    })

    it('takes a list pushed to the Player, and ignores one older than it holds', async () => {
        const { host, session, notifications, gameId, dispose } = await replayHostedPlayer('p1')
        try {
            session.listenToGame()
            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            const pushed = (update: unknown, game = gameId) =>
                notifications.emit({
                    eventType: NotificationEventType.Data,
                    channel: NotificationChannel.User,
                    notification: {
                        id: 'pushed',
                        type: NotificationCategory.Replay,
                        action: ReplayNotificationAction.Update,
                        data: { gameId: game, update }
                    }
                })

            host.revert('t1')
            const undone = JSON.parse(JSON.stringify(host.lists.update('p1')))
            await pushed(undone, 'another-game')
            expect(session.redoableAction).toBeUndefined()

            await pushed(undone)
            expect(session.redoableAction?.type).toBe('tally')
            expect(session.redoableAction?.createdAt).toBeInstanceOf(Date)

            await pushed({
                kind: 'cleared',
                playerId: 'p1',
                revision: host.lists.revisionOf('p1') - 1
            })
            expect(session.redoableAction?.type).toBe('tally')

            await pushed({
                kind: 'cleared',
                playerId: 'p1',
                revision: host.lists.revisionOf('p1') + 1
            })
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('keeps its own lists when the Site Frontend it runs under cannot carry the host’s', async () => {
        const host = new ReplayNoteHost()
        const remote = new EarlierRemote(host, 'p1')
        const { session, dispose } = replayHostedSession(host, 'p1', remote)
        try {
            await settle(session)
            await session.applyAction(tally('t1', host.game.id, 'p1'))
            await settle(session)
            await session.undo()
            await settle(session)
            expect(session.redoableAction?.type).toBe('tally')

            const submit = vi.spyOn(remote, 'applyAction')
            await session.redo()
            await settle(session)
            expect(submit.mock.calls[0][2]).toBeUndefined()
            expect(session.redoableAction).toBeUndefined()
        } finally {
            dispose()
        }
    })
})

describe('undoableTargets', () => {
    it('stops at another Player and does not include earlier own actions behind them', async () => {
        const { session, gameId, arrives, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(step('s0', gameId, 'p1'))
            await settle(session)
            await arrives(step('s1', gameId, 'p2'))
            expect(session.undoableTargets).toEqual([])

            await session.applyAction(tally('t1', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)

            expect(session.undoableTargets.map((action) => action.id)).toEqual(['t2', 't1'])
            expect(session.undoableTargets[0]).toBe(session.undoableAction)
        } finally {
            dispose()
        }
    })

    it('stops at a revealing action for a hosted Player', async () => {
        const { session, gameId, dispose } = await hostedPlayer('p1')
        try {
            await session.applyAction(tally('t0', gameId, 'p1'))
            await settle(session)
            await session.applyAction({ ...tally('t1', gameId, 'p1'), revealsInfo: true })
            await settle(session)
            expect(session.undoableTargets).toEqual([])

            await session.applyAction(tally('t2', gameId, 'p1'))
            await settle(session)
            await session.applyAction(tally('t3', gameId, 'p1'))
            await settle(session)

            expect(session.undoableTargets.map((action) => action.id)).toEqual(['t3', 't2'])
        } finally {
            dispose()
        }
    })

    it('caps hosted Player undoableTargets at 10 newest-first', async () => {
        const { session, gameId, dispose } = await hostedPlayer('p1')
        try {
            for (let index = 1; index <= 12; index++) {
                await session.applyAction(tally(`t${index}`, gameId, 'p1'))
                await settle(session)
            }

            expect(session.undoableTargets).toHaveLength(10)
            expect(session.undoableTargets[0]).toBe(session.undoableAction)
            expect(session.undoableTargets.map((action) => action.id)).toEqual([
                't12',
                't11',
                't10',
                't9',
                't8',
                't7',
                't6',
                't5',
                't4',
                't3'
            ])
        } finally {
            dispose()
        }
    })

    it('caps Administrator undoableTargets at 10 across players', async () => {
        const { session, gameId, dispose } = await hostedViewer('admin')
        try {
            for (let index = 1; index <= 12; index++) {
                const playerId = session.gameState.activePlayerIds[0]
                await session.applyAction(step(`s${index}`, gameId, playerId))
                await settle(session)
            }

            expect(session.undoableTargets).toHaveLength(10)
            expect(session.undoableTargets[0].id).toBe('s12')
            expect(session.undoableTargets[9].id).toBe('s3')
        } finally {
            dispose()
        }
    })
})
