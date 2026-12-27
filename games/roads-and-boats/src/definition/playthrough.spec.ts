import { describe, expect, it } from 'vitest'
import { Prng, validateGameResult } from '@tabletop/common'
import { MODULES } from '../components/modules.js'
import { RoadsAndBoatsGameStateValidator } from '../model/gameState.js'
import { Table } from '../testing/table.js'
import { MachineState } from './states.js'

const everything = Object.fromEntries(MODULES.map((module) => [module, true]))

describe('Roads & Boats playthroughs', () => {
    it.each([
        { count: 1, seed: 3, config: { map: 'small-world-s42' } },
        { count: 2, seed: 9, config: { map: 'random-small' } },
        { count: 3, seed: 5, config: { map: 'random-medium', ...everything } },
        { count: 4, seed: 7, config: { map: 'four-winds', ...everything } }
    ])('plays $count players on $config.map to the end', ({ count, seed, config }) => {
        const table = new Table(count, seed, config)
        const random = new Prng({ seed, invocations: 0 })
        table.playBotUntil(({ state }) => state.machineState === MachineState.EndOfGame, random)
        expect(RoadsAndBoatsGameStateValidator.Check(table.state)).toBe(true)
        expect(() => validateGameResult(table.state)).not.toThrow()
    })
})
