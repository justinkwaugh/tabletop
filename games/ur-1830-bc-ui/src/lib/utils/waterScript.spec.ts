import { describe, expect, it } from 'vitest'
import { Prng, type GameAction } from '@tabletop/common'
import { ActionType, type UrGameState } from '@tabletop/ur-1830-bc'
import { Table, engine } from '@tabletop/ur-1830-bc/testing'
import { dropsOf, heldAt, irrigatedOf, settleWater, waterEvents } from './waterScript.js'

const WATER_ACTIONS: string[] = [ActionType.FlowWater, ActionType.DistributeWater]

// A bot game's water actions, each with the state before and after it: every action the
// engine processed is applied again on its own, without its follow-ups.
function waterSteps() {
    const table = new Table(4, 5)
    const random = new Prng({ seed: 5, invocations: 0 })
    const steps: { from: UrGameState; to: UrGameState; action: GameAction }[] = []
    for (let move = 0; move < 1500 && table.state.result === undefined; move++) {
        let from = table.state
        for (const processed of table.playBot(random)) {
            const { forwardPatch: _forward, undoPatch: _undo, ...action } = processed
            const to = engine.applyProcessedAction({ state: from, action, game: table.game })
            if (WATER_ACTIONS.includes(action.type)) steps.push({ from, to, action: processed })
            from = to
        }
    }
    return steps
}

describe('the water an action shows', () => {
    const steps = waterSteps()

    it('covers rainy seasons where kings divide water and pumps send it on', () => {
        const events = steps.flatMap(({ from, action }) => waterEvents(from, action))
        expect(steps.some(({ action }) => action.type === ActionType.DistributeWater)).toBe(true)
        expect(events.some((event) => event.kind === 'send' && !event.drop)).toBe(true)
        expect(events.some((event) => event.kind === 'merge')).toBe(true)
    })

    it('ends every action where its state puts the water', () => {
        for (const { from, to, action } of steps) {
            const { drops, held, irrigated } = settleWater(from, waterEvents(from, action))
            const label = `${action.type} ${action.id}`
            const byKey = (a: { key: string }, b: { key: string }) => a.key.localeCompare(b.key)
            expect([...drops.values()].toSorted(byKey), label).toEqual(dropsOf(to).toSorted(byKey))
            expect(held, label).toEqual(heldAt(to))
            expect(irrigated, label).toEqual(irrigatedOf(to))
        }
    })
})
