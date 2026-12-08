import { afterEach, describe, expect, it } from 'vitest'
import { MachineState } from '@tabletop/prairie-railroads'
import {
    cardChoiceTable,
    disposeSessions,
    growthChoiceTable,
    hydrated,
    initialOfferingTable,
    shareOfferTable
} from '$lib/testing/sessionHarness.js'
import { waitingFor } from './waiting.js'

afterEach(() => disposeSessions())

describe('what the waiting view says the table waits on', () => {
    it('names the turn player choosing a card', () => {
        const state = hydrated(cardChoiceTable())
        expect(waitingFor(state)).toEqual({
            playerId: state.turnPlayerId(),
            doing: 'is choosing a card'
        })
    })

    // Random games reach the growth choice slowly.
    it('names the card’s player choosing a city to grow', { timeout: 30_000 }, () => {
        const state = hydrated(growthChoiceTable())
        expect(state.machineState).toBe(MachineState.ChoosingGrowth)
        expect(waitingFor(state)).toEqual({
            playerId: state.turnPlayerId(),
            doing: 'is choosing a city to grow'
        })
    })

    it('names the player offering a share', () => {
        const state = hydrated(shareOfferTable())
        expect(waitingFor(state)).toEqual({
            playerId: state.turnPlayerId(),
            doing: 'is offering a share'
        })
    })

    it('names the bidder on the clock, not the turn player', () => {
        const state = hydrated(initialOfferingTable(1))
        const bidder = state.bidding().currentBidderId
        expect(waitingFor(state)).toEqual({ playerId: bidder, doing: 'is bidding' })
    })
})
