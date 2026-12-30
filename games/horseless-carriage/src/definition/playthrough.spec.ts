import { describe, expect, it } from 'vitest'
import { Prng, validateGameResult } from '@tabletop/common'
import { buildProblems } from '../model/building.js'
import { HorselessGameStateValidator } from '../model/gameState.js'
import { emptyOrder } from '../model/order.js'
import { Table } from '../testing/table.js'

const games = [3, 4, 5].flatMap((count) =>
    [false, true].map((introductory) => ({ count, introductory }))
)

describe('Horseless Carriage playthroughs', () => {
    it.each(games)(
        'plays $count players, introductory $introductory',
        ({ count, introductory }) => {
            const table = new Table(count, { seed: count, config: { introductory } })
            const random = new Prng({ seed: count * 7, invocations: 0 })
            table.playBotUntil(({ state }) => state.result !== undefined, random)
            const state = table.hydrated
            expect(HorselessGameStateValidator.Check(table.state)).toBe(true)
            expect(() => validateGameResult(table.state)).not.toThrow()
            expect(state.year).toBeLessThanOrEqual(7)
            for (const player of state.players) {
                expect(player.factory.floors).toHaveLength(Math.min(7, state.year + 1))
                const faults = buildProblems(state, player, emptyOrder()).map(({ fault }) => fault)
                expect(faults).toEqual(state.year < 7 ? ['expansionMissing'] : [])
            }
            for (const { buyers } of state.market) {
                expect(Object.values(buyers).every((count) => count >= 0)).toBe(true)
            }
            expect(Math.max(...state.players.map(({ wealth }) => wealth))).toBeGreaterThan(0)
        }
    )
})
