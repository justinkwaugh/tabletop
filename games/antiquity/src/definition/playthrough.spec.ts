import { describe, expect, it } from 'vitest'
import { Prng } from '@tabletop/common'
import { AntiquityGameStateValidator } from '../model/gameState.js'
import { Table } from '../testing/table.js'
import { MachineState } from './states.js'

describe('Antiquity playthroughs', () => {
    it.each([
        { count: 2, seed: 9, introductory: false },
        { count: 3, seed: 5, introductory: true },
        { count: 4, seed: 7, introductory: false }
    ])('plays $count players, introductory $introductory', ({ count, seed, introductory }) => {
        const table = new Table(count, seed, { introductory })
        const random = new Prng({ seed, invocations: 0 })
        table.playBotUntil(
            ({ state, hydrated }) =>
                state.machineState === MachineState.EndOfGame || hydrated.round() > 12,
            random
        )
        const state = table.hydrated
        expect(AntiquityGameStateValidator.Check(table.state)).toBe(true)
        for (const player of state.players) {
            const men = state.men(player)
            expect(men.free).toBeGreaterThanOrEqual(0)
            expect(Object.values(player.estate.goods).every((held) => held >= 0)).toBe(true)
        }
        const occupied = state.countryside.producers.flatMap(({ stock }) => stock)
        expect(new Set(occupied).size).toBe(occupied.length)
        if (introductory) expect(state.famine).toBeLessThan(count * 4)
    })
})
