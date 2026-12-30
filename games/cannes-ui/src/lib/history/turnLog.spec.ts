// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { scenarioFile } from '../../testing/scenarios.js'
import { deedsOf, turnLog } from './turnLog.js'

const { actions, state } = scenarioFile('game-over')
const log = turnLog(actions, state.players[0].playerId)

describe('the history by turns', () => {
    it('has one entry for each turn, each with its player', () => {
        expect(log.length).toBeGreaterThan(10)
        const names = new Set(state.players.map(({ playerId }) => playerId))
        for (const { playerId } of log) expect(names).toContain(playerId)
        expect(new Set(log.map(({ id }) => id)).size).toBe(log.length)
    })

    it('says something of every turn', () => {
        for (const { deeds } of log) expect(deeds.length).toBeGreaterThan(0)
    })

    it('tells the same deed done twice in a row once', () => {
        for (const { deeds } of log) {
            deeds.slice(1).forEach((deed, index) => {
                const both = [deeds[index].kind, deed.kind]
                expect(both).not.toEqual(['laid', 'laid'])
                expect(both).not.toEqual(['made', 'made'])
                expect(both).not.toEqual(['rods', 'rods'])
            })
        }
    })

    it('adds up to the profit of every player', () => {
        const profits = new Map<string | undefined, number>()
        for (const { playerId, deeds } of log) {
            for (const deed of deeds) {
                if (deed.kind !== 'released') continue
                profits.set(playerId, (profits.get(playerId) ?? 0) + deed.profit)
            }
        }
        for (const { playerId, score } of state.players) {
            expect(profits.get(playerId) ?? 0).toBe(score)
        }
    })

    it('leaves nothing out that another list would tell', () => {
        expect(deedsOf(actions).length).toBeLessThanOrEqual(
            log.reduce((sum, { deeds }) => sum + deeds.length, 0)
        )
    })
})
