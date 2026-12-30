import { GameResult } from '@tabletop/common'
import { HydratedFeudumGameState, MachineState } from '@tabletop/feudum'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import { fixtureNamed } from '$lib/testing/fixtures.js'
import { scoreWords, seatOrder, seatPanelOf } from './seatPanel.js'

let host: FeudumHost

beforeAll(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined)
    host = new FeudumHost(3)
    await host.playStartingGoods()
})

afterAll(() => {
    host.close()
    vi.restoreAllMocks()
})

function withScores(scores: readonly number[]): HydratedFeudumGameState {
    const state = new HydratedFeudumGameState(structuredClone(host.state))
    seatOrder(state).forEach((playerId, index) => {
        state.getPlayerState(playerId).score = scores[index] ?? 0
    })
    return state
}

const nameOf = (playerId: string) => `Name ${playerId}`

function ribbons(state: HydratedFeudumGameState) {
    return seatOrder(state).map(
        (playerId) => seatPanelOf({ state, playerId, viewerId: playerId, nameOf }).ribbon
    )
}

describe('R-6 the scores in the seat panels, with the leader marked', () => {
    it('each seat panel holds its seat’s name and score, in turn order', () => {
        const state = withScores([12, 31, 7])
        expect(ribbons(state).map(({ name, score }) => ({ name, score }))).toEqual(
            seatOrder(state).map((playerId, index) => ({
                name: nameOf(playerId),
                score: [12, 31, 7][index]
            }))
        )
    })

    it('the seat panel of the top score marks the leader', () => {
        const state = withScores([12, 31, 7])
        expect(ribbons(state).map(({ leading }) => leading)).toEqual([false, true, false])
    })

    it('seats tied on the top score share the lead', () => {
        const state = withScores([20, 20, 5])
        expect(ribbons(state).map(({ leading }) => leading)).toEqual([true, true, false])
    })

    it('with every score at 0, no seat leads', () => {
        const state = withScores([0, 0, 0])
        expect(ribbons(state).some(({ leading }) => leading)).toBe(false)
    })

    it('seats level at the top all lead once any score is not 0, a loss counting', () => {
        const led = (scores: readonly number[]) =>
            ribbons(withScores(scores)).map(({ leading }) => leading)
        expect(led([24, 24, 24])).toEqual([true, true, true])
        expect(led([0, -2, 0])).toEqual([true, false, true])
        expect(led([-3, -3, -3])).toEqual([true, true, true])
    })
})

describe('R-6.3 once the game has a result, the mark is the winners’ alone', () => {
    function ended(
        scores: readonly number[],
        winners: readonly number[],
        result: GameResult
    ): HydratedFeudumGameState {
        const state = withScores(scores)
        const seats = seatOrder(state)
        state.result = result
        state.winningPlayerIds = winners.map((index) => seats[index])
        return state
    }
    const marks = (state: HydratedFeudumGameState) =>
        ribbons(state).map(({ leading, won }) => ({ leading, won }))
    const Wears = { leading: true, won: true }
    const None = { leading: false, won: false }

    it('a seat level on vp that lost on the barrels wears none', () => {
        expect(marks(ended([40, 40, 12], [1], GameResult.Win))).toEqual([None, Wears, None])
    })

    it('winners who share it all wear it', () => {
        expect(marks(ended([40, 40, 12], [0, 1], GameResult.Draw))).toEqual([Wears, Wears, None])
    })

    it('a called game’s named winner wears it, whatever the scores', () => {
        expect(marks(ended([40, 30, 12], [2], GameResult.Win))).toEqual([None, None, Wears])
    })

    it('a called game with no winner marks nobody', () => {
        expect(marks(ended([40, 30, 12], [], GameResult.Abandoned))).toEqual([None, None, None])
    })

    it('its words: "leading" in play, "winner" at the end, a true minus for a loss', () => {
        const words = (state: HydratedFeudumGameState) => ribbons(state).map(scoreWords)
        expect(words(withScores([12, -12, 7]))).toEqual(['12 vp, leading', '−12 vp', '7 vp'])
        expect(words(ended([40, 40, 12], [1], GameResult.Win))).toEqual([
            '40 vp',
            '40 vp, winner',
            '12 vp'
        ])
    })
})

describe('R-3.1 the hand on the band', () => {
    const counts = (state: HydratedFeudumGameState) =>
        seatOrder(state).map(
            (playerId) =>
                seatPanelOf({ state, playerId, viewerId: undefined, nameOf }).cards.handCount
        )

    it('goes once the final scoring is recorded', async () => {
        const { host: table } = await fixtureNamed('game-end').build()
        const state = new HydratedFeudumGameState(structuredClone(table.state))
        expect(state.machineState).toBe(MachineState.EndOfGame)
        expect(counts(state)).toEqual(seatOrder(state).map(() => undefined))
        table.close()
    })

    it('stays in a called game, where cards are still in hand', async () => {
        const { host: table } = await fixtureNamed('seats-two').build()
        const state = new HydratedFeudumGameState(structuredClone(table.state))
        state.result = GameResult.Abandoned
        expect(counts(state)).toEqual([4, 4])
        table.close()
    })
})
