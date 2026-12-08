import { HydratedFeudumGameState } from '@tabletop/feudum'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { FeudumHost } from '$lib/testing/sessionHarness.js'
import { seatOrder, seatPanelOf } from './seatPanel.js'

/** Contract, Seat panel */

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

    it('with every score the same, no seat leads', () => {
        const state = withScores([0, 0, 0])
        expect(ribbons(state).some(({ leading }) => leading)).toBe(false)
    })
})
