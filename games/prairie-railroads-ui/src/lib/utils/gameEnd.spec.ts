import { afterEach, describe, expect, it } from 'vitest'
import { disposeSessions, finishedTable, hydrated } from '$lib/testing/sessionHarness.js'
import { gameEndView } from './gameEnd.js'

afterEach(() => disposeSessions())

describe('the game-end panel', () => {
    const state = hydrated(finishedTable(4))

    it('names the winners the game recorded', () => {
        expect(gameEndView(state).winnerIds).toEqual(state.winningPlayerIds)
        expect(gameEndView(state).winnerIds.length).toBeGreaterThan(0)
    })

    it('ranks every player by final cash, richest first, as figures', () => {
        const { ranking } = gameEndView(state)
        expect(ranking.map((row) => row.playerId).toSorted()).toEqual(
            state.players.map((player) => player.playerId).toSorted()
        )
        for (const row of ranking) {
            expect(row.cash).toBe(state.getPlayerState(row.playerId).cash)
        }
        expect(ranking.map((row) => row.cash)).toEqual(
            ranking.map((row) => row.cash).toSorted((a, b) => b - a)
        )
    })

    it('gives players with equal cash the same place', () => {
        const tied = hydrated(finishedTable(4))
        const [first, second, third, fourth] = tied.players
        first.cash = 150
        second.cash = 150
        third.cash = 120
        fourth.cash = 90
        const places = new Map(gameEndView(tied).ranking.map((row) => [row.playerId, row.place]))
        expect(places.get(first.playerId)).toBe(places.get(second.playerId))
        expect(places.get(third.playerId)).toBe((places.get(first.playerId) ?? 0) + 2)
    })
})
