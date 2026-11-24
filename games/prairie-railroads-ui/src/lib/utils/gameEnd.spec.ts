import { afterEach, describe, expect, it } from 'vitest'
import { GameResult } from '@tabletop/common'
import { PrairieRuntime } from '@tabletop/prairie-railroads'
import {
    disposeSessions,
    finishedTable,
    hydrated,
    outOfCardsTable,
    tiedFinishedTable
} from '$lib/testing/sessionHarness.js'
import { gameEndView } from './gameEnd.js'

afterEach(() => disposeSessions())

describe('the game-end panel', () => {
    const table = finishedTable(4)
    const state = hydrated(table)

    it('names the winners the game recorded', () => {
        expect(gameEndView(state, table.actions).winnerIds).toEqual(state.winningPlayerIds)
        expect(gameEndView(state, table.actions).winnerIds.length).toBeGreaterThan(0)
    })

    it('ranks every player by final cash, richest first, as figures', () => {
        const { ranking } = gameEndView(state, table.actions)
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
        const places = new Map(
            gameEndView(tied, table.actions).ranking.map((row) => [row.playerId, row.place])
        )
        expect(places.get(first.playerId)).toBe(places.get(second.playerId))
        expect(places.get(third.playerId)).toBe((places.get(first.playerId) ?? 0) + 2)
    })

    it('says the eighth Pay Dividends ended the game', () => {
        expect(gameEndView(state, table.actions).endLabel).toBe('Eighth Pay Dividends')
    })

    it('says the game ran out of cards when the turn player had nothing to play or draw', () => {
        const out = outOfCardsTable()
        expect(gameEndView(hydrated(out), out.actions).endLabel).toBe('Out of cards')
    })
})

describe('a tied game', () => {
    const table = tiedFinishedTable()
    const state = hydrated(table)
    const view = gameEndView(state, table.actions)
    const best = Math.max(...state.players.map((player) => player.cash))
    const leaders = state.players
        .filter((player) => player.cash === best)
        .map((player) => player.playerId)
        .toSorted()

    it('is a draw shared by every player with the most money, each scoring that cash', () => {
        expect(leaders.length).toBeGreaterThan(1)
        expect(state.result).toBe(GameResult.Draw)
        expect(state.winningPlayerIds.toSorted()).toEqual(leaders)
        const scores = PrairieRuntime.scoring?.finalScores(state)
        expect(leaders.map((playerId) => scores?.[playerId])).toEqual(leaders.map(() => best))
    })

    it('names every player with the most money as a winner', () => {
        expect(view.winnerIds.toSorted()).toEqual(leaders)
    })

    it('ranks the players with the most money as equal first', () => {
        expect(view.ranking.slice(0, leaders.length).map((row) => row.place)).toEqual(
            leaders.map(() => 1)
        )
        expect(
            view.ranking
                .filter((row) => row.place === 1)
                .map((row) => row.playerId)
                .toSorted()
        ).toEqual(leaders)
    })
})
