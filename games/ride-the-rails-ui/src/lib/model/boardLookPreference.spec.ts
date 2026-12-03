import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import { PhaseName } from '@tabletop/ride-the-rails'
import { buildState } from '@tabletop/ride-the-rails/testing'
import { disposeSessions, openSessionOn } from '$lib/testing/sessionHarness.js'

afterEach(() => {
    disposeSessions()
    vi.restoreAllMocks()
})

describe('the board look, a preference of the player’s own', () => {
    it('starts on the atlas, and each toggle switches between atlas and classic and saves it', async () => {
        const session = await openSessionOn(buildState({ phase: PhaseName.Build }))
        const save = vi.spyOn(session.preferences, 'set')
        expect(session.boardLook).toBe('atlas')

        session.toggleBoardLook()
        flushSync()
        expect(session.boardLook).toBe('classic')
        expect(save).toHaveBeenLastCalledWith({ boardLook: 'classic' })

        session.toggleBoardLook()
        flushSync()
        expect(session.boardLook).toBe('atlas')
        expect(save).toHaveBeenLastCalledWith({ boardLook: 'atlas' })
    })

    it('changes nothing in the game: no action is sent and the state stays as it was', async () => {
        const session = await openSessionOn(buildState({ phase: PhaseName.Build }))
        const state = session.gameState
        const actions = session.actions.length
        session.toggleBoardLook()
        flushSync()
        expect(session.gameState).toBe(state)
        expect(session.actions).toHaveLength(actions)
    })
})
