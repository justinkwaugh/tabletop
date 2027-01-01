import { assertExists, MAX_PLAN_LENGTH, MAX_PLANNED_STEPS } from '@tabletop/common'
import { done, pave } from '@tabletop/common/test-fixtures/paving-game'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { named, PavingTable, settled, type PavingSession } from './tests/pavingTable.fixture.js'

const { info } = vi.hoisted(() => ({ info: vi.fn() }))
vi.mock('svelte-sonner', () => ({ toast: { info, error: vi.fn() } }))

// Fields a and b are p1's until p1 is done for the round, and c is p3's.
describe('Playing on while others hold a Player up', () => {
    let table: PavingTable
    let session: PavingSession

    const fields = (state: { paved: Record<string, string> }) =>
        Object.keys(state.paved).toSorted().join('')
    const steps = () => session.plannedSteps.map(({ action, status }) => `${action.id} ${status}`)
    const isPlanning = () => session.plannedSteps.length > 0
    const targets = () => session.undoableTargets.map(named)
    const play = async (...actions: Parameters<PavingSession['applyAction']>[0][]) => {
        for (const action of actions) {
            await session.applyAction(action)
            await settled(session)
        }
    }
    const undo = async (target = session.undoableAction, ...kept: string[]) => {
        await session.undoCommittedAction(
            target,
            kept.length > 0 ? kept.map((name) => shownAction(name)) : undefined
        )
        await settled(session)
    }
    const shownAction = (name: string) => {
        const action = session.actions.find((one) => named(one) === name)
        assertExists(action, `No ${name} on screen`)
        return action
    }
    const redo = async () => {
        await session.redo()
        await settled(session)
    }
    const elsewhere = async (...actions: Parameters<PavingTable['elsewhere']>[0][]) => {
        for (const action of actions) {
            await table.elsewhere(action)
            await settled(session)
        }
    }

    beforeEach(async () => {
        info.mockClear()
        table = new PavingTable('p2')
        session = await table.open()
    })
    afterEach(() => table.close())

    it('plays at once what nobody holds up', async () => {
        await play(pave('x', 'p2'))
        expect(table.history).toEqual(['p2-x'])
        expect(isPlanning()).toBe(false)
        expect(session.mayPlanAhead).toBe(true)
    })

    it('shows a held-up Action as done and keeps it with the host', async () => {
        await play(pave('a', 'p2'))
        expect(table.history).toEqual(['planAhead'])
        expect(table.plan).toEqual(['p2-a'])
        expect(steps()).toEqual(['p2-a played'])
        expect(fields(session.gameState)).toBe('a')
        expect(fields(session.recordedGameState)).toBe('')
        expect(session.actions.map(named)).toEqual(['planAhead', 'p2-a'])
        expect(session.actions.filter((action) => session.isPlanned(action)).map(named)).toEqual([
            'p2-a'
        ])
        expect(session.shown).toEqual(['p2-a: a'])
    })

    it('goes on from there, playing now what can be played now', async () => {
        await play(pave('a', 'p2'), pave('x', 'p2'), pave('b', 'p2'), done('p2'))
        expect(table.history).toEqual(['planAhead', 'p2-x'])
        expect(table.plan).toEqual(['p2-a', 'p2-b', 'p2-done'])
        expect(fields(session.gameState)).toBe('abx')
        expect(session.gameState.done).toEqual(['p2'])
        expect(session.plannedSteps.map(({ position }) => fields(position))).toEqual([
            'x',
            'ax',
            'abx'
        ])
        expect(session.isMyTurn).toBe(false)
        expect(fields(session.recordedGameState)).toBe('x')
    })

    it('shows what others do under the plan', async () => {
        await play(pave('a', 'p2'))
        await elsewhere(pave('y', 'p3'))
        expect(fields(session.gameState)).toBe('ay')
        expect(fields(session.recordedGameState)).toBe('y')
        expect(session.shown).toEqual(['p2-a: a', 'p3-y: ay'])
        expect(session.actions.map(named)).toEqual(['planAhead', 'p3-y', 'p2-a'])
    })

    it('has the plan played as soon as it can be, without showing it a second time', async () => {
        await play(pave('a', 'p2'), done('p2'))
        await elsewhere(done('p1'))
        expect(table.history).toEqual(['planAhead', 'p1-done', 'p2-a', 'p2-done'])
        expect(table.plan).toEqual([])
        expect(steps()).toEqual([])
        expect(fields(session.gameState)).toBe('a')
        expect(fields(session.recordedGameState)).toBe('a')
        expect(session.shown).toEqual(['p2-a: a', 'p2-done: a', 'p1-done: a', 'at once: a'])
        expect(table.api.askedToPlay).toEqual([2])
    })

    it('has what it can played and waits on with the rest', async () => {
        await play(pave('a', 'p2'), pave('c', 'p2'))
        await elsewhere(done('p1'))
        expect(table.history).toEqual(['planAhead', 'p1-done', 'p2-a'])
        expect(table.plan).toEqual(['p2-c'])
        expect(fields(session.gameState)).toBe('ac')
        expect(isPlanning()).toBe(true)
        await elsewhere(done('p3'))
        expect(table.history.slice(3)).toEqual(['p3-done', 'p2-c', 'endPlan'])
        expect(session.recordedGameState.paved).toEqual({ a: 'p2', c: 'p2' })
    })

    describe('when the others will still change what there is to plan with', () => {
        beforeEach(async () => {
            table.close()
            table = new PavingTable('p2', { leftForLast: { a: 'p1' } })
            session = await table.open()
        })

        it('shows that before anything is planned', async () => {
            expect(fields(session.gameState)).toBe('a')
            expect(fields(session.recordedGameState)).toBe('')
            expect(isPlanning()).toBe(false)
            expect(session.mayPlanAhead).toBe(true)
        })

        it('plays and plans from there as ever', async () => {
            await play(pave('x', 'p2'))
            expect(table.history).toEqual(['p2-x'])
            expect(fields(session.gameState)).toBe('ax')
            expect(targets()).toEqual(['p2-x'])
            await play(pave('b', 'p2'))
            expect(table.plan).toEqual(['p2-b'])
            expect(fields(session.gameState)).toBe('abx')
            await undo()
            expect(table.plan).toEqual([])
            await undo()
            expect(table.history).toEqual([])
            expect(fields(session.gameState)).toBe('a')
        })

        it('is explored from the game as it is, until something is planned', async () => {
            await session.startExploring()
            await settled(session)
            expect(session.isExploring).toBe(true)
            expect(fields(session.gameState)).toBe('')
            session.explorations.endExploring()
            await settled(session)
            expect(fields(session.gameState)).toBe('a')
            await play(pave('b', 'p2'))
            await session.startExploring()
            await settled(session)
            expect(fields(session.gameState)).toBe('ab')
        })

        it('shows it once it has come to that without a second time', async () => {
            await elsewhere(done('p1'))
            expect(fields(session.gameState)).toBe('a')
            expect(session.recordedGameState.paved).toEqual({ a: 'p1' })
            expect(session.shown.every((shown) => shown.endsWith(': a'))).toBe(true)
        })
    })

    it('has a plan played that came due while the game was not open', async () => {
        await play(pave('a', 'p2'))
        table.close()
        await table.elsewhere(done('p1'))
        session = await table.open()
        expect(table.history).toEqual(['planAhead', 'p1-done', 'p2-a', 'endPlan'])
        expect(fields(session.gameState)).toBe('a')
        expect(isPlanning()).toBe(false)
    })

    it('opens with the plan played on screen', async () => {
        await play(pave('a', 'p2'))
        table.close()
        session = await table.open()
        expect(fields(session.gameState)).toBe('a')
        expect(steps()).toEqual(['p2-a played'])
        expect(session.shown).toEqual([])
    })

    describe('when a planned Action fails', () => {
        beforeEach(async () => {
            await play(pave('a', 'p2'), pave('b', 'p2'), pave('c', 'p2'))
            await elsewhere(pave('b', 'p1'))
        })

        it('keeps what works before it and leaves the rest standing', () => {
            expect(steps()).toEqual(['p2-a played', 'p2-b failed', 'p2-c behind'])
            expect(fields(session.gameState)).toBe('ab')
            expect(session.gameState.paved).toEqual({ a: 'p2', b: 'p1' })
        })

        it('puts what the Player does instead in its place', async () => {
            await play(pave('d', 'p2'))
            expect(table.history).toEqual(['planAhead', 'p1-b', 'p2-d'])
            session.dropPlannedSteps(['p2-b'])
            await settled(session)
            expect(steps()).toEqual(['p2-a played', 'p2-c played'])
            expect(table.plan).toEqual(['p2-a', 'p2-c'])
        })

        it('takes back what waits behind it before anything else', async () => {
            expect(targets()).toEqual(['p2-c', 'p2-b', 'p2-a'])
            await undo()
            expect(steps()).toEqual(['p2-a played', 'p2-b failed'])
            await undo()
            expect(steps()).toEqual(['p2-a played'])
            expect(table.plan).toEqual(['p2-a'])
        })
    })

    describe('when the Player plans on before an Action that failed', () => {
        const fieldsPlanned = () =>
            session.plannedSteps.map(({ action }) => ('field' in action ? action.field : ''))

        beforeEach(async () => {
            table.close()
            const held = ['a', 'b', 'c', 'd', 'e']
            table = new PavingTable('p2', {
                reserved: Object.fromEntries(held.map((field) => [field, 'p1']))
            })
            session = await table.open()
            await play(pave('a', 'p2'), pave('b', 'p2'), pave('c', 'p2'))
            await elsewhere(pave('a', 'p1'))
            await play(pave('d', 'p2'), pave('e', 'p2'))
        })

        it('takes back first what was planned last', async () => {
            expect(fieldsPlanned()).toEqual(['d', 'e', 'a', 'b', 'c'])
            expect(targets()).toEqual(['p2-e', 'p2-d', 'p2-c', 'p2-b', 'p2-a'])
            await undo()
            expect(table.plan).toEqual(['p2-d', 'p2-a', 'p2-b', 'p2-c'])
            await undo()
            expect(steps()).toEqual(['p2-a failed', 'p2-b behind', 'p2-c behind'])
        })

        it('takes back what the list names up to a step, and brings it back in place', async () => {
            await undo(session.undoableTargets[2])
            expect(table.plan).toEqual(['p2-a', 'p2-b'])
            for (const field of ['c', 'd', 'e']) {
                expect(session.redoableAction).toMatchObject({ field })
                await redo()
            }
            expect(fieldsPlanned()).toEqual(['d', 'e', 'a', 'b', 'c'])
            expect(session.redoableAction).toBeUndefined()
        })

        it('still goes by when each was planned once the failed one is left out', async () => {
            session.dropPlannedSteps(['p2-a'])
            await settled(session)
            expect(targets()).toEqual(['p2-e', 'p2-d', 'p2-c', 'p2-b'])
            for (let press = 0; press < 3; press++) await undo()
            expect(table.plan).toEqual(['p2-b'])
            for (let press = 0; press < 3; press++) await redo()
            expect(fieldsPlanned()).toEqual(['d', 'e', 'b', 'c'])
        })

        it('takes back a step with all behind it where the kept ones are named', async () => {
            await undo(shownAction('p2-d'), 'p2-e')
            expect(table.plan).toEqual(['p2-e'])
        })

        it('goes by the plan where the host has it from before', async () => {
            table.close()
            session = await table.open()
            expect(targets()).toEqual(['p2-c', 'p2-b', 'p2-a', 'p2-e', 'p2-d'])
        })
    })

    describe('when the turn is handed back for an Action that failed', () => {
        beforeEach(async () => {
            await play(pave('a', 'p2'), pave('d', 'p2'))
            await elsewhere(pave('a', 'p1'))
            await table.aMinuteLater()
            await settled(session)
        })

        it('shows what is left of the plan', () => {
            expect(table.history).toEqual(['planAhead', 'p2-d', 'p1-a', 'endPlan'])
            expect(steps()).toEqual(['p2-a failed'])
            expect(session.isMyTurn).toBe(true)
        })

        it('has the Player wait again for what they plan instead', async () => {
            await play(pave('b', 'p2'))
            expect(table.history.at(-1)).toBe('planAhead')
            expect(table.plan).toEqual(['p2-b', 'p2-a'])
            session.dropPlannedSteps(['p2-a'])
            await settled(session)
            await elsewhere(done('p1'))
            expect(table.history.slice(5)).toEqual(['p1-done', 'p2-b', 'endPlan'])
            expect(fields(session.recordedGameState)).toBe('abd')
        })

        it('goes on in the game once nothing is left of it', async () => {
            session.dropPlannedSteps(['p2-a'])
            await settled(session)
            expect(isPlanning()).toBe(false)
            expect(targets()).toEqual(['p2-d'])
            await play(pave('e', 'p2'))
            expect(table.history.at(-1)).toBe('p2-e')
            await play(pave('b', 'p2'))
            expect(table.history.at(-1)).toBe('planAhead')
            expect(steps()).toEqual(['p2-b played'])
        })
    })

    it('has what waited behind one that failed wait there again after Undo and Redo', async () => {
        await play(pave('a', 'p2'), pave('x', 'p2'), pave('c', 'p2'), done('p2'))
        await elsewhere(pave('a', 'p1'))
        expect(steps()).toEqual(['p2-a failed', 'p2-c behind', 'p2-done behind'])
        await undo()
        await undo()
        await redo()
        await redo()
        expect(table.history).toEqual(['planAhead', 'p2-x', 'p1-a', 'endPlan'])
        expect(session.plannedSteps).toMatchObject([
            { action: { type: 'pave', field: 'a' }, status: 'failed' },
            { action: { type: 'pave', field: 'c' }, status: 'behind' },
            { action: { type: 'done' }, status: 'behind' }
        ])
        expect(session.redoableAction).toBeUndefined()
    })

    it('puts an Action that is held up as well before the one that failed', async () => {
        await play(pave('a', 'p2'), pave('b', 'p2'))
        await elsewhere(pave('a', 'p1'))
        expect(steps()).toEqual(['p2-a failed', 'p2-b behind'])
        await play(pave('c', 'p2'))
        expect(table.plan).toEqual(['p2-c', 'p2-a', 'p2-b'])
        expect(steps()).toEqual(['p2-c played', 'p2-a failed', 'p2-b behind'])
    })

    describe('when the plan is full', () => {
        const held = Array.from({ length: MAX_PLANNED_STEPS + 1 }, (_, index) => `f${index}`)
        const [extra, ...full] = held
        const tooMany = 'Your plan is full. Choose Done, or undo something first.'

        beforeEach(async () => {
            table.close()
            const reserved = Object.fromEntries(held.map((field) => [field, 'p1']))
            table = new PavingTable('p2', { reserved })
            session = await table.open()
            await play(pave(full[0], 'p2'))
            table.close()
            table.plans.write(
                'p2',
                full.map((field) => pave(field, 'p2'))
            )
            session = await table.open()
        })

        it('takes in no more of it, and leaves the table as it is', async () => {
            expect(table.plan).toHaveLength(MAX_PLANNED_STEPS)
            await play(pave(extra, 'p2'))
            expect(info).toHaveBeenCalledWith(tooMany)
            expect(table.plan).toHaveLength(MAX_PLANNED_STEPS)
            expect(session.gameState.paved).not.toHaveProperty(extra)
            expect(session.shown).toEqual([])
        })

        it('still plays what can be played now', async () => {
            await play(pave('x', 'p2'))
            expect(table.history).toEqual(['planAhead', 'p2-x'])
            expect(info).not.toHaveBeenCalled()
        })

        it('has room to finish the turn', async () => {
            await play(done('p2'))
            expect(info).not.toHaveBeenCalled()
            expect(table.plan).toHaveLength(MAX_PLANNED_STEPS + 1)
            expect(table.plan.length).toBeLessThanOrEqual(MAX_PLAN_LENGTH)
            expect(session.gameState.done).toEqual(['p2'])
        })

        it('keeps what can be done again', async () => {
            await play(done('p2'))
            await undo()
            await play(pave(extra, 'p2'))
            expect(info).toHaveBeenCalledWith(tooMany)
            await redo()
            expect(session.gameState.done).toEqual(['p2'])
        })

        it('takes in another once one is taken back', async () => {
            await undo()
            await play(pave(extra, 'p2'))
            expect(info).not.toHaveBeenCalled()
            expect(table.plan).toHaveLength(MAX_PLANNED_STEPS)
            expect(table.plan.at(-1)).toBe(`p2-${extra}`)
        })
    })

    it('takes back the plan first and the played Actions after it', async () => {
        await play(pave('x', 'p2'), pave('a', 'p2'), pave('b', 'p2'))
        expect(targets()).toEqual(['p2-b', 'p2-a', 'p2-x'])
        await undo()
        expect(table.plan).toEqual(['p2-a'])
        expect(fields(session.gameState)).toBe('ax')
        await undo()
        expect(table.history).toEqual(['p2-x'])
        expect(isPlanning()).toBe(false)
        expect(targets()).toEqual(['p2-x'])
        await undo()
        expect(table.history).toEqual([])
        expect(fields(session.gameState)).toBe('')
    })

    it('takes back a played Action with all that is planned', async () => {
        await play(pave('x', 'p2'), pave('a', 'p2'), pave('b', 'p2'))
        await undo(session.undoableTargets[2])
        expect(table.history).toEqual([])
        expect(fields(session.gameState)).toBe('')
        expect(isPlanning()).toBe(false)
    })

    it('takes back what the host has played of a plan, along with the plan', async () => {
        await play(pave('a', 'p2'))
        await elsewhere(done('p1'))
        expect(targets()).toEqual(['p2-a'])
        await undo()
        expect(table.history).toEqual(['p1-done'])
        expect(fields(session.gameState)).toBe('')
        await redo()
        expect(table.history).toHaveLength(2)
        expect(fields(session.gameState)).toBe('a')
    })

    describe('an Undo that keeps later Actions', () => {
        beforeEach(async () => {
            await play(pave('x', 'p2'), pave('a', 'p2'), pave('y', 'p2'), pave('b', 'p2'))
            await elsewhere(pave('z', 'p3'))
        })

        it('leaves what was played and what is planned, and Redo brings the rest back', async () => {
            await undo(shownAction('p2-x'), 'planAhead', 'p2-y', 'p2-a', 'p2-b')
            expect(table.history).toEqual(['planAhead', 'p2-y', 'p3-z'])
            expect(table.plan).toEqual(['p2-a', 'p2-b'])
            expect(fields(session.gameState)).toBe('abyz')
            expect(steps()).toEqual(['p2-a played', 'p2-b played'])
            await redo()
            expect(fields(session.gameState)).toBe('abxyz')
            expect(session.redoableAction).toBeUndefined()
        })

        it.each([
            ['in one request', false, 0],
            ['in two where the host is from before', true, 1]
        ])('can take one step out of the plan as well, %s', async (_, isOld, edits) => {
            table.api.leavesPlanOnUndo = isOld
            const editPlan = vi.spyOn(table.api, 'editPlan')
            await undo(shownAction('p2-x'), 'planAhead', 'p2-y', 'p2-b')
            expect(editPlan).toHaveBeenCalledTimes(edits)
            expect(table.plan).toEqual(['p2-b'])
            expect(fields(session.gameState)).toBe('byz')
            await redo()
            await redo()
            expect(fields(session.gameState)).toBe('abxyz')
            expect(table.plan).toHaveLength(2)
        })

        it('takes out a step that the host has yet to hear of', async () => {
            const { promise, resolve } = Promise.withResolvers<void>()
            table.api.beforeEdit = () => promise
            vi.spyOn(table.api, 'editPlan')
            await play(pave('c', 'p2'))
            await undo(shownAction('p2-x'), 'planAhead', 'p2-y', 'p2-a', 'p2-b')
            expect(table.history).toEqual(['planAhead', 'p2-y', 'p3-z'])
            resolve()
            await vi.waitFor(() => expect(table.api.editPlan).toHaveBeenCalledTimes(2))
            await settled(session)
            expect(table.plan).toEqual(['p2-a', 'p2-b'])
            expect(steps()).toEqual(['p2-a played', 'p2-b played'])
        })

        it('can take one step out of the plan alone', async () => {
            await undo(shownAction('p2-a'), 'p2-b')
            expect(table.history).toEqual(['p2-x', 'planAhead', 'p2-y', 'p3-z'])
            expect(table.plan).toEqual(['p2-b'])
            expect(fields(session.gameState)).toBe('bxyz')
            await redo()
            expect(fields(session.gameState)).toBe('abxyz')
        })

        it('leaves all as it was when it does not reach the host', async () => {
            const error = vi.spyOn(console, 'error').mockImplementation(() => {})
            table.api.isOffline = true
            await undo(shownAction('p2-x'), 'planAhead', 'p2-y', 'p2-b')
            table.api.isOffline = false
            expect(table.plan).toEqual(['p2-a', 'p2-b'])
            expect(fields(session.gameState)).toBe('abxyz')
            expect(session.redoableAction).toBeUndefined()
            error.mockRestore()
        })

        it('is not for a site that cannot ask the host for it', async () => {
            expect(session.canKeepOnUndo).toBe(true)
            table.api.supportsKeepingOnUndo = false
            expect(session.canKeepOnUndo).toBe(false)
            await expect(undo(shownAction('p2-x'), 'p2-y')).rejects.toThrow('cannot keep')
            expect(fields(session.gameState)).toBe('abxyz')
        })
    })

    it('keeps the plan when an Undo does not reach the host', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        await play(pave('x', 'p2'), pave('a', 'p2'), pave('b', 'p2'))
        table.api.isOffline = true
        await undo(session.undoableTargets[2])
        table.api.isOffline = false
        expect(table.history).toEqual(['p2-x', 'planAhead'])
        expect(table.plan).toEqual(['p2-a', 'p2-b'])
        expect(steps()).toEqual(['p2-a played', 'p2-b played'])
        expect(session.redoableAction).toBeUndefined()
        error.mockRestore()
    })

    it('keeps the plan the host has when a change does not reach it', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {})
        await play(pave('a', 'p2'))
        table.api.isOffline = true
        await play(pave('b', 'p2'))
        table.api.isOffline = false
        expect(steps()).toEqual(['p2-a played'])
        expect(fields(session.gameState)).toBe('a')
        error.mockRestore()
    })

    it('brings planned Actions back one by one', async () => {
        await play(pave('a', 'p2'), pave('b', 'p2'))
        await undo()
        await undo()
        expect(table.history).toEqual([])
        await redo()
        expect(fields(session.gameState)).toBe('a')
        await redo()
        expect(fields(session.gameState)).toBe('ab')
        expect(session.plannedSteps).toHaveLength(2)
        expect(session.redoableAction).toBeUndefined()
        expect(table.plan).toHaveLength(2)
    })

    it('brings back a played Action after the host has ended the emptied plan', async () => {
        await play(pave('a', 'p2'), pave('x', 'p2'), pave('y', 'p2'))
        await undo()
        expect(table.history).toEqual(['planAhead', 'p2-x', 'p2-y', 'endPlan'])
        await undo()
        expect(table.history).toEqual(['planAhead', 'p2-x', 'endPlan'])
        await redo()
        expect(fields(session.gameState)).toBe('xy')
        await redo()
        expect(fields(session.gameState)).toBe('axy')
        expect(session.redoableAction).toBeUndefined()
    })

    it('brings back a played Action and then what was planned after it', async () => {
        await play(pave('x', 'p2'), pave('a', 'p2'))
        await undo(session.undoableTargets[1])
        expect(fields(session.gameState)).toBe('')
        await redo()
        expect(fields(session.gameState)).toBe('x')
        await redo()
        expect(fields(session.gameState)).toBe('ax')
        expect(table.plan).toHaveLength(1)
    })

    describe('a Redo that fails', () => {
        beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))
        afterEach(() => vi.mocked(console.error).mockRestore())

        it('leaves what starts a plan to be done again', async () => {
            await play(pave('a', 'p2'), pave('b', 'p2'))
            await undo()
            await undo()
            table.api.isOffline = true
            await redo()
            expect(fields(session.gameState)).toBe('')
            table.api.isOffline = false
            await redo()
            await redo()
            expect(fields(session.gameState)).toBe('ab')
            expect(session.redoableAction).toBeUndefined()
        })

        it('leaves what joins a plan to be done again, in the same order', async () => {
            await play(pave('a', 'p2'), pave('b', 'p2'), pave('c', 'p2'))
            await undo()
            await undo()
            table.api.isOffline = true
            await redo()
            await redo()
            expect(steps()).toEqual(['p2-a played'])
            table.api.isOffline = false
            await redo()
            expect(fields(session.gameState)).toBe('ab')
            await redo()
            expect(fields(session.gameState)).toBe('abc')
            expect(table.plan).toHaveLength(3)
            expect(session.redoableAction).toBeUndefined()
        })

        describe('on its way to the host', () => {
            const planned = () => table.plans.of('p2').steps.map(({ id }) => id)
            const loseNextEdit = () => {
                const { promise, resolve } = Promise.withResolvers<void>()
                table.api.beforeEdit = async () => {
                    await promise
                    throw Error('Lost')
                }
                return async () => {
                    resolve()
                    await settled(session)
                }
            }

            it('is not done twice when only the answer is lost', async () => {
                await play(pave('a', 'p2'), pave('b', 'p2'))
                await undo()
                const editPlan = table.api.editPlan.bind(table.api)
                vi.spyOn(table.api, 'editPlan').mockImplementationOnce(async (...edit) => {
                    await editPlan(...edit)
                    throw Error('Answer lost')
                })
                await redo()
                await redo()
                expect(planned()).toEqual(['p2-a', 'p2-b'])
                expect(session.redoableAction).toBeUndefined()
            })

            it('is not offered again when the plan is played before the answer', async () => {
                await play(pave('a', 'p2'))
                await undo()
                const applyAction = table.api.applyAction.bind(table.api)
                vi.spyOn(table.api, 'applyAction').mockImplementationOnce(async (...submission) => {
                    const answer = await applyAction(...submission)
                    await table.elsewhere(done('p1'))
                    await table.aMinuteLater()
                    return answer
                })
                await redo()
                expect(fields(session.recordedGameState)).toBe('a')
                expect(session.redoableAction).toBeUndefined()
            })

            it('goes before what came back without it', async () => {
                await play(pave('a', 'p2'), pave('b', 'p2'), pave('c', 'p2'))
                await undo()
                await undo()
                const lose = loseNextEdit()
                await redo()
                await redo()
                await lose()
                expect(planned()).toEqual(['p2-a', 'p2-c'])
                expect(session.redoableAction?.id).toBe('p2-b')
                await redo()
                expect(planned()).toEqual(['p2-a', 'p2-b', 'p2-c'])
                expect(session.redoableAction).toBeUndefined()
            })

            it('goes before what came back without it and was taken back again', async () => {
                await play(pave('a', 'p2'), pave('b', 'p2'), pave('c', 'p2'))
                await undo()
                await undo()
                const lose = loseNextEdit()
                await redo()
                await redo()
                await undo()
                await lose()
                expect(session.redoableAction?.id).toBe('p2-b')
                await redo()
                await redo()
                expect(planned()).toEqual(['p2-a', 'p2-b', 'p2-c'])
            })

            it('goes before what an Undo that was lost left in the plan', async () => {
                await play(pave('a', 'p2'), pave('b', 'p2'), pave('c', 'p2'))
                const lose = loseNextEdit()
                await undo()
                await undo()
                await redo()
                await lose()
                expect(planned()).toEqual(['p2-a', 'p2-b', 'p2-c'])
                expect(session.redoableAction).toBeUndefined()
            })

            it('is offered once the plan is heard of when only the answer to its Undo is lost', async () => {
                await play(pave('a', 'p2'), pave('b', 'p2'))
                const editPlan = table.api.editPlan.bind(table.api)
                vi.spyOn(table.api, 'editPlan').mockImplementationOnce(async (...edit) => {
                    await editPlan(...edit)
                    throw Error('Answer lost')
                })
                await undo()
                expect(planned()).toEqual(['p2-a'])
                await undo(shownAction('p2-a'), 'p2-b')
                expect(planned()).toEqual([])
                await redo()
                await redo()
                expect(planned()).toEqual(['p2-a', 'p2-b'])
            })

            it('comes back after an Undo that was lost is made again', async () => {
                await play(pave('a', 'p2'), pave('b', 'p2'))
                table.api.isOffline = true
                await undo()
                expect(steps()).toEqual(['p2-a played', 'p2-b played'])
                expect(session.redoableAction).toBeUndefined()
                table.api.isOffline = false
                await undo()
                await redo()
                expect(planned()).toEqual(['p2-a', 'p2-b'])
                expect(session.redoableAction).toBeUndefined()
            })
        })

        it('leaves what is no longer possible to be done again once it is', async () => {
            await play(pave('a', 'p2'), pave('c', 'p2'), pave('b', 'p2'))
            await undo()
            await undo()
            await elsewhere(pave('c', 'p3'))
            await redo()
            expect(info).toHaveBeenCalledWith('That is not possible right now')
            expect(session.redoableAction?.id).toBe('p2-c')
        })
    })

    it('takes back a whole turn of many planned Actions without leaving the plan behind', async () => {
        const fieldsHeld = Array.from({ length: 12 }, (_, index) => `f${index}`)
        table.close()
        table = new PavingTable('p2', {
            reserved: Object.fromEntries(fieldsHeld.map((field) => [field, 'p1']))
        })
        session = await table.open()
        await play(...fieldsHeld.map((field) => pave(field, 'p2')))
        expect(table.history).toEqual(['planAhead'])
        await session.undoCommittedAction(shownAction('p2-f0'), [])
        await settled(session)
        expect(table.history).toEqual([])
        expect(table.plan).toEqual([])
        expect(isPlanning()).toBe(false)
    })

    it('makes a change again on the plan the host has by then', async () => {
        await play(pave('a', 'p2'), pave('b', 'p2'))
        table.api.beforeEdit = () => {
            table.plans.write('p2', [pave('b', 'p2')])
        }
        await play(pave('c', 'p2'))
        expect(table.plan).toEqual(['p2-b', 'p2-c'])
        expect(steps()).toEqual(['p2-b played', 'p2-c played'])
    })

    describe('a Player who wants to be asked first', () => {
        const anyway = () =>
            session.revisePlan('own-action', (steps) => [
                ...steps.map((step) => ({ ...step, after: undefined })),
                done('p2')
            ])

        beforeEach(async () => {
            const asking = { ...pave('b', 'p2'), after: 1 }
            await play(pave('a', 'p2'), asking, done('p2'))
        })

        it('has finished until there is a reason to ask', async () => {
            expect(session.isMyTurn).toBe(false)
            await elsewhere(pave('y', 'p3'), done('p1'))
            expect(table.history.slice(3)).toEqual(['p2-a', 'endPlan'])
            expect(steps()).toEqual(['p2-b played'])
            expect(session.isMyTurn).toBe(true)
        })

        it('has the rest played at once when they do not mind', async () => {
            await elsewhere(pave('y', 'p3'), done('p1'))
            anyway()
            await settled(session)
            expect(table.history.slice(5)).toEqual(['p2-b', 'p2-done'])
            expect(table.plan).toEqual([])
        })

        it('is asked again about what they took back and want after all', async () => {
            await elsewhere(pave('y', 'p3'), done('p1'))
            await undo()
            expect(steps()).toEqual([])
            await redo()
            expect(session.plannedSteps).toMatchObject([
                { action: { type: 'pave', field: 'b', after: 1 }, status: 'played' }
            ])
            expect(table.history.slice(3)).toEqual(['p2-a', 'endPlan'])
        })
    })

    it('changes what is planned where it stands', async () => {
        await play(pave('a', 'p2'), pave('b', 'p2'))
        const shown = [...session.shown]
        session.revisePlan('other-action', (steps) => steps.map((step) => ({ ...step, after: 5 })))
        await settled(session)
        expect(session.plannedSteps.map(({ action }) => action)).toMatchObject([
            { id: 'p2-a', after: 5 },
            { id: 'p2-b', after: 5 }
        ])
        expect(table.plans.of('p2').steps).toMatchObject([{ after: 5 }, { after: 5 }])
        expect(session.shown).toEqual(shown)
    })

    it('steps through the planned Actions in History View', async () => {
        await play(pave('x', 'p2'), pave('a', 'p2'), pave('b', 'p2'))
        await session.history.goToPreviousAction()
        await settled(session)
        expect(fields(session.gameState)).toBe('ax')
        expect(isPlanning()).toBe(false)
        await session.history.goToPreviousAction()
        await settled(session)
        expect(fields(session.gameState)).toBe('x')
        session.history.goToEnd()
        await settled(session)
        expect(fields(session.gameState)).toBe('abx')
        expect(isPlanning()).toBe(true)
    })

    it('starts over in the next round', async () => {
        await play(pave('a', 'p2'), done('p2'))
        await elsewhere(done('p3'), done('p1'))
        expect(session.gameState.round).toBe(2)
        expect(isPlanning()).toBe(false)
        await play(pave('b', 'p2', 2))
        expect(steps()).toEqual(['p2-b played'])
    })

    it('turns down what cannot be done, planned or not', async () => {
        await play(pave('a', 'p2'), { ...pave('a', 'p2'), id: 'again' })
        expect(info).toHaveBeenCalledWith('That has to wait until your plan has been played')
        expect(table.plan).toEqual(['p2-a'])
        expect(steps()).toEqual(['p2-a played'])
    })

    it('goes back to the game as it stood when the host cannot be reached', async () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => {})
        table.api.isOffline = true
        await play(pave('a', 'p2'))
        expect(fields(session.gameState)).toBe('')
        expect(isPlanning()).toBe(false)
        expect(session.actions).toEqual([])
        table.api.isOffline = false
        await play(pave('b', 'p2'))
        expect(steps()).toEqual(['p2-b played'])
        log.mockRestore()
    })

    it('leaves everything to be played in turn where the host keeps no plans', async () => {
        table.close()
        table.api.supportsPlanning = false
        session = await table.open()
        await play(pave('a', 'p2'))
        expect(table.history).toEqual([])
        expect(isPlanning()).toBe(false)
        expect(session.mayPlanAhead).toBe(false)
    })
})
