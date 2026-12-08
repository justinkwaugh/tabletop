import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushSync } from 'svelte'
import {
    disposeSessions,
    initialOfferingTable,
    openSessionHoldingSaves,
    openSessionOn,
    singleBuildTable
} from '$lib/testing/sessionHarness.js'

afterEach(() => {
    disposeSessions()
    vi.restoreAllMocks()
})

describe('the board look, a preference of the player’s own', () => {
    it('starts on the classic board, and each toggle switches to the atlas and back and saves it', async () => {
        const session = await openSessionOn(singleBuildTable())
        const save = vi.spyOn(session.preferences, 'set')
        expect(session.boardLook).toBe('classic')

        session.toggleBoardLook()
        flushSync()
        expect(session.boardLook).toBe('atlas')
        expect(save).toHaveBeenLastCalledWith({ boardLook: 'atlas' })

        session.toggleBoardLook()
        flushSync()
        expect(session.boardLook).toBe('classic')
        expect(save).toHaveBeenLastCalledWith({ boardLook: 'classic' })
    })

    it('changes nothing in the game: no action is sent and the state stays as it was', async () => {
        const session = await openSessionOn(singleBuildTable())
        const apply = vi.spyOn(session, 'applyAction')
        const state = session.gameState
        const actions = session.actions.length
        session.toggleBoardLook()
        flushSync()
        expect(session.gameState).toBe(state)
        expect(session.actions).toHaveLength(actions)
        expect(apply).not.toHaveBeenCalled()
    })

    it('switches while a save is in flight, which holds every game control', async () => {
        const { session, release } = await openSessionHoldingSaves(initialOfferingTable(1))
        const saving = session.placeBid(session.gameState.smallestBid())
        await vi.waitFor(() => expect(session.busy).toBe(true))
        const before = session.boardLook

        session.toggleBoardLook()
        flushSync()
        expect(session.busy).toBe(true)
        expect(session.boardLook).not.toBe(before)

        release()
        await saving
    })
})
