import { describe, expect, it } from 'vitest'
import { Prng, assertExists, validateGameResult } from '@tabletop/common'
import { MODULES } from '../components/modules.js'
import { TransporterKind } from '../components/transporters.js'
import { RoadsAndBoatsGameStateValidator } from '../model/gameState.js'
import { addTransporter } from '../model/fleet.js'
import { SEATS, Table } from '../testing/table.js'
import { ActionType } from './actions.js'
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

    it.each([
        { count: 2, seed: 4, config: { map: 'random-small', ...everything } },
        { count: 4, seed: 6, config: { map: 'random-medium', ...everything } }
    ])('plays $count players at one screen to the end, one at a time', (setup) => {
        const { count, seed, config } = setup
        const table = new Table(count, seed, config, SEATS.slice(0, count), true)
        const random = new Prng({ seed, invocations: 0 })
        const crowds = new Set<string>()
        table.playBotUntil(({ state }) => {
            if (state.activePlayerIds.length > 1) crowds.add(state.machineState)
            return state.machineState === MachineState.EndOfGame
        }, random)
        expect([...crowds]).toEqual([])
        expect(RoadsAndBoatsGameStateValidator.Check(table.state)).toBe(true)
        expect(() => validateGameResult(table.state)).not.toThrow()
    })

    // No bot saves up for a plane.
    it.each([
        { count: 2, seed: 8, hotseat: false },
        { count: 3, seed: 12, hotseat: true }
    ])('plays $count players with planes to the end', ({ count, seed, hotseat }) => {
        const config = { map: 'random-medium', ...everything }
        const table = new Table(count, seed, config, SEATS.slice(0, count), hotseat)
        const random = new Prng({ seed, invocations: 0 })
        table.playBotTo(MachineState.Working, random)
        table.edit((state) => {
            for (const { playerId, home } of state.players) {
                assertExists(home, `${playerId} has no home`)
                addTransporter(state, playerId, TransporterKind.Plane, { place: home })
            }
        })
        table.playBotTo(MachineState.EndOfGame, random)
        const flown = new Set<string>(table.processed.map(({ type }) => type))
        for (const type of [ActionType.Fly, ActionType.DropGoods, ActionType.LandPlane]) {
            expect(flown).toContain(type)
        }
        expect(RoadsAndBoatsGameStateValidator.Check(table.state)).toBe(true)
    })
})
