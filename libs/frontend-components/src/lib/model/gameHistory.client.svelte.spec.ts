import { describe, expect, it } from 'vitest'
import { ActionSource, createAction, startsInstructedTurn } from '@tabletop/common'
import {
    createPrivateHandGame,
    DrawSchema,
    PlaySchema
} from '@tabletop/common/test-fixtures/private-hand'
import { GameContext } from './gameContext.svelte.js'
import { GameHistory } from './gameHistory.svelte.js'
import { uiRuntime } from './tests/privateHandSession.fixture.js'

// History navigation releases its stepping guard on a timer.
const settleTimers = () => new Promise((resolve) => setTimeout(resolve, 0))

function historyOfTwoPlays() {
    const { game, state, firstPlay } = createPrivateHandGame()
    const context = new GameContext({ runtime: uiRuntime, game, state, actions: [] })
    context.applyAction(firstPlay)
    context.applyAction(
        createAction(PlaySchema, {
            id: 'second-play',
            gameId: game.id,
            playerId: 'p2',
            cardId: 'r2'
        })
    )
    const seen: (number | undefined)[] = []
    const replayingSeen: boolean[] = []
    const viewed: { history?: { viewedActionCount: number | undefined; replaying: boolean } } = {}
    const history = new GameHistory(context, {
        waitForTransitionSettled: async () => {
            seen.push(viewed.history?.viewedActionCount)
            replayingSeen.push(viewed.history?.replaying ?? false)
        }
    })
    viewed.history = history
    const draw = () => {
        const action = createAction(DrawSchema, { id: 'draw', gameId: game.id, playerId: 'p1' })
        return context.applyAction(action).processedActions[0]
    }
    return { history, seen, replayingSeen, draw }
}

describe('GameHistory viewed position', () => {
    it('is the visible action count in History View and nothing in Live View', async () => {
        const { history } = historyOfTwoPlays()
        expect(history.viewedActionCount).toBeUndefined()
        await history.goToActionIndex(0, { exact: true })
        expect(history.viewedActionCount).toBe(1)
    })

    it('stays in Live View while a replay started there plays', async () => {
        const { history, seen } = historyOfTwoPlays()
        await history.replayRange(1, 1, { holdMs: 0 })
        expect(seen.length).toBeGreaterThan(0)
        expect(seen.every((count) => count === undefined)).toBe(true)
        expect(history.viewedActionCount).toBeUndefined()
    })

    it('stays on the viewed position while a replay started there plays', async () => {
        const { history, seen } = historyOfTwoPlays()
        await history.goToActionIndex(0, { exact: true })
        await settleTimers()
        await history.replayRange(1, 1, { holdMs: 0 })
        expect(seen.length).toBeGreaterThan(0)
        expect(seen.every((count) => count === 1)).toBe(true)
        expect(history.viewedActionCount).toBe(1)
    })

    it('says a replay is playing only while it plays', async () => {
        const { history, replayingSeen } = historyOfTwoPlays()
        expect(history.replaying).toBe(false)
        await history.goToActionIndex(0, { exact: true })
        await settleTimers()
        await history.replayRange(1, 1, { holdMs: 0 })
        expect(replayingSeen.length).toBeGreaterThan(0)
        expect(replayingSeen.every(Boolean)).toBe(true)
        expect(history.replaying).toBe(false)
    })
})

describe('GameHistory going to before an Action', () => {
    it('finds the Action by its id, not where the caller last saw it', async () => {
        const { history } = historyOfTwoPlays()
        await history.goToBeforeAction(0, 'second-play')
        expect(history.viewedActionCount).toBe(1)
    })

    it('leaves a copy of the history that does not hold the Action', async () => {
        const { history, draw } = historyOfTwoPlays()
        await history.goToActionIndex(0, { exact: true })
        await settleTimers()
        const latest = draw()
        await history.goToBeforeAction(0, latest.id)
        expect(history.viewedActionCount).toBe(2)
    })

    it('goes by the index for a caller that names no Action', async () => {
        const { history } = historyOfTwoPlays()
        await history.goToBeforeAction(1)
        expect(history.viewedActionCount).toBe(1)
    })

    it('stays where it is when the Action is gone', async () => {
        const { history } = historyOfTwoPlays()
        await history.goToBeforeAction(1, 'gone')
        expect(history.viewedActionCount).toBeUndefined()
    })
})

describe('GameHistory stepping over an instructed turn', () => {
    function historyEndingIn(viewer: string) {
        const { game, state, firstPlay } = createPrivateHandGame()
        const context = new GameContext({ runtime: uiRuntime, game, state, actions: [] })
        context.applyAction(firstPlay)
        context.applyAction(
            createAction(PlaySchema, {
                gameId: game.id,
                playerId: 'p2',
                cardId: 'r2',
                source: ActionSource.System,
                instructedBy: 'stock@1'
            })
        )
        return new GameHistory(context, {
            shouldAutoStepAction: () => true,
            stopsBefore: (actions, next) => startsInstructedTurn(actions, next, viewer) || undefined
        })
    }

    it('stops where the viewer’s turn starts in both directions', async () => {
        const history = historyEndingIn('p2')
        await history.goToPreviousAction()
        await settleTimers()
        expect(history.actionIndex).toBe(0)
        await history.goToBeginning()
        await settleTimers()
        await history.goToNextAction()
        expect(history.actionIndex).toBe(0)
        expect(history.inHistory).toBe(true)
    })

    it('skips the same action for another player', async () => {
        const history = historyEndingIn('p1')
        await history.goToPreviousAction()
        expect(history.actionIndex).toBe(-1)
    })
})
