import { done, pave } from '@tabletop/common/test-fixtures/paving-game'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { named, PavingTable, settled, type PavingSession } from './tests/pavingTable.fixture.js'

const { error } = vi.hoisted(() => ({ error: vi.fn() }))
vi.mock('svelte-sonner', () => ({ toast: { info: vi.fn(), error } }))

// Everybody paves at the same time, so the host takes an Action whatever the others did since.
describe('An Action accepted before the news of another Player’s Undo', () => {
    let table: PavingTable
    let session: PavingSession
    const shown = () => session.actions.map(named)

    beforeEach(async () => {
        error.mockClear()
        table = new PavingTable('p2')
        session = await table.open()
        await table.elsewhere(pave('x', 'p1'))
        await settled(session)
    })
    afterEach(() => table.close())

    it.each([
        ['took their Action back', [], ['p2-y']],
        ['did something else instead', [pave('w', 'p1')], ['p1-w', 'p2-y']],
        ['did more than that instead', [pave('w', 'p1'), pave('v', 'p1')], ['p1-w', 'p1-v', 'p2-y']]
    ])('stays on screen when they %s', async (_, instead, expected) => {
        const news = await table.unheard(...instead)
        await session.applyAction(pave('y', 'p2'))
        await settled(session)
        expect(table.history).toEqual(expected)
        expect(shown()).toEqual(expected)

        for (const hear of news) {
            await hear()
            await settled(session)
            expect(shown()).toEqual(expected)
        }
        expect(error).not.toHaveBeenCalled()

        await table.elsewhere(pave('z', 'p3'))
        await settled(session)
        expect(shown()).toEqual([...expected, 'p3-z'])
    })

    it('goes out with the group the rules give it, where the table left that out', async () => {
        await session.applyAction({ ...pave('y', 'p2'), simultaneousGroupId: undefined })
        await settled(session)
        const { actions } = await table.api.getGame(session.game.id)
        expect(actions.at(-1)?.simultaneousGroupId).toBe('round-1')
    })

    it('goes out with the current group while an earlier position is on screen', async () => {
        for (const playerId of ['p1', 'p2', 'p3']) await table.elsewhere(done(playerId))
        await settled(session)
        await session.history.goToBeginning()
        await settled(session)
        expect(session.gameState.round).toBe(1)
        await session.applyAction({ ...pave('y', 'p2'), simultaneousGroupId: undefined })
        const { actions } = await table.api.getGame(session.game.id)
        expect(actions.at(-1)).toMatchObject({ type: 'pave', simultaneousGroupId: 'round-2' })
    })

    it('goes out with the position it was chosen on', async () => {
        const { actionCount, actionChecksum } = session.gameState
        await session.applyAction(pave('y', 'p2'))
        await settled(session)
        expect(table.api.seen).toEqual([{ actionCount, actionChecksum }])
    })
})
