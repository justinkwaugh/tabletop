import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { PlayerVoteKind, type GameAction, type UndoVote } from '@tabletop/common'
import { note, step, tally } from '@tabletop/common/test-fixtures/note-game'
import { HarnessGameService } from '../harness/harnessGameService.svelte.js'
import { NoteHost, hostedSession } from './tests/noteHost.fixture.js'
import { settle } from './tests/privateHandSession.fixture.js'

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

    it('has nothing left to redo once a redone Action is rejected', async () => {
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
            expect(session.redoableAction).toBeUndefined()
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

    it('shows a disabled replay plan when nothing in the tail is runnable yet, and clears on another Player acting', async () => {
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
            expect(session.replayPlan).toBeUndefined()
        } finally {
            dispose()
        }
    })

    it('stops replaying and drops the remaining queue if the host rejects a replayed step', async () => {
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
            expect(session.replayPlan).toBeUndefined()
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
