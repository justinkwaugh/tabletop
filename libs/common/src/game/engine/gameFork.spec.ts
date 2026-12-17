import { describe, expect, it } from 'vitest'
import { createGameFork } from './gameFork.js'
import { createNoteGame, note, noteGameRuntime, step } from './tests/noteGame.js'

describe('forking a game', () => {
    it('takes its last action time from the last move, not a standing declaration', () => {
        const { engine, game, state } = createNoteGame()
        const moved = new Date(Date.UTC(2026, 0, 1, 2))
        const declared = new Date(Date.UTC(2026, 0, 1, 13))
        const stepped = engine.executeCanonicalAction({
            action: { ...step('s', game.id, 'p1'), createdAt: moved },
            state,
            game
        })
        const noted = engine.executeCanonicalAction({
            action: { ...note('n', game.id, 'p3', 'waiting'), createdAt: declared },
            state: stepped.updatedState,
            game
        })
        const fork = createGameFork({
            game,
            state: noted.updatedState,
            actions: [...stepped.processedActions, ...noted.processedActions],
            actionIndex: 1,
            runtime: noteGameRuntime
        })
        expect(fork.game.lastActionAt).toEqual(moved)
        expect(fork.game.lastActionPlayerId).toBe('p1')
    })
})
