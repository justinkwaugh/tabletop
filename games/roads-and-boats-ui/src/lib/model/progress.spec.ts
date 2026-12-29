import { Prng } from '@tabletop/common'
import { MachineState, Phase, phaseRank } from '@tabletop/roads-and-boats'
import { Position, Table } from '@tabletop/roads-and-boats/testing'
import { expect, it } from 'vitest'
import { isSetup, phaseOf, turnOf } from './progress.js'

const position = new Position({ rows: [[0, 'p p']] }).edit((state) => {
    state.getPlayerState('ann').phase = Phase.Building
    state.getPlayerState('ben').phase = Phase.Movement
})

it('is in the phase of the player who looks, or of the last one', () => {
    expect(phaseOf(position.state, 'ann')).toBe(Phase.Building)
    expect(phaseOf(position.state)).toBe(Phase.Movement)
})

it.each([
    ['at one screen', true],
    ['with everybody at once', false]
])('only goes forward from one decision to the next, %s', (_, isShared) => {
    const table = new Table(3, 5, { map: 'random-small' }, undefined, isShared)
    const random = new Prng({ seed: 5, invocations: 0 })
    const viewers = isShared ? [undefined] : [undefined, 'ann', 'ben', 'cleo']
    const reached = new Map<string | undefined, number>()
    let settings = 0
    while (table.state.turn < 9 && !table.state.result) {
        const { hydrated } = table
        if (hydrated.machineState === MachineState.SettingOrder) settings++
        for (const viewer of isSetup(hydrated) ? [] : viewers) {
            const at = turnOf(hydrated) * 10 + phaseRank(phaseOf(hydrated, viewer))
            expect(at).toBeGreaterThanOrEqual(reached.get(viewer) ?? 0)
            reached.set(viewer, at)
        }
        table.playBot(random)
    }
    expect(settings).toBeGreaterThan(0)
})

it('fires the plants for the turn to come', () => {
    const { state } = position
    expect(turnOf(state)).toBe(1)
    state.machineState = MachineState.FiringPlants
    expect([turnOf(state), phaseOf(state, 'ann')]).toEqual([2, Phase.Production])
})

it('has no turn before the homes are chosen', () => {
    const { state } = position
    expect(isSetup(state)).toBe(false)
    state.machineState = MachineState.ChoosingHomes
    expect(isSetup(state)).toBe(true)
})
