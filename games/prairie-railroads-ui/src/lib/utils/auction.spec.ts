import { afterEach, describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import { AuctionKind, MachineState } from '@tabletop/prairie-railroads'
import {
    disposeSessions,
    initialOfferingTable,
    openSessionOn,
    shareOfferTable,
    tableWhere
} from '$lib/testing/sessionHarness.js'
import { auctionTerms, highBid, shareOfferChoices } from './auction.js'

afterEach(() => disposeSessions())

const SLOW = { timeout: 60_000 }

describe('the auction terms', () => {
    it('name the opener and the minimum bid in the initial offering', async () => {
        const session = await openSessionOn(initialOfferingTable(1))
        const view = session.auctionView
        assertExists(view, 'An initial offering is open')
        assertExists(view.openerId, 'Someone opened it')
        expect(auctionTerms(view)).toEqual({ openerId: view.openerId, minimum: 1 })
    })

    it(
        'give the minimum bid in an Offer Stock auction, and the offerer of their own share',
        SLOW,
        async () => {
            const session = await openSessionOn(
                tableWhere(
                    (state) =>
                        state.machineState === MachineState.Bidding &&
                        state.auction?.kind === AuctionKind.OfferStock
                )
            )
            const view = session.auctionView
            assertExists(view, 'An Offer Stock auction is open')
            expect(auctionTerms(view)).toEqual({
                minimum: session.gameState.minimumBid(view.railroadId),
                sellerId: view.sellerId
            })
        }
    )
})

describe('the high bid', () => {
    it('is none before the first bid', () => {
        expect(
            highBid([
                { playerId: 'dana', passed: false },
                { playerId: 'rhys', passed: true }
            ])
        ).toBeUndefined()
    })

    it('is the largest bid in and who made it, a pass keeping its bid', () => {
        expect(
            highBid([
                { playerId: 'dana', bid: 24, passed: false },
                { playerId: 'rhys', bid: 30, passed: true },
                { playerId: 'ann', bid: 36, passed: false },
                { playerId: 'tovah', passed: false }
            ])
        ).toEqual({ playerId: 'ann', bid: 36 })
    })
})

describe('the share offer choice', () => {
    it(
        'offers a personal card’s treasury shares with their minimums, and own shares under Yours',
        SLOW,
        async () => {
            const session = await openSessionOn(shareOfferTable())
            const choices = shareOfferChoices(session.gameState, session.shareOffers)
            expect(choices.treasury).toEqual(
                session.shareOffers
                    .filter((offer) => !offer.ownShare)
                    .map((offer) => ({
                        railroadId: offer.railroadId,
                        minimum: session.gameState.minimumBid(offer.railroadId)
                    }))
            )
            expect(choices.yours.map((choice) => choice.railroadId)).toEqual(
                session.shareOffers
                    .filter((offer) => offer.ownShare)
                    .map((offer) => offer.railroadId)
            )
            expect(choices.yours.length).toBeGreaterThan(0)
            expect(choices.treasury.length).toBeGreaterThan(0)
        }
    )

    it(
        'offers only the railroads with the most unsold shares from a drawn card, and no Yours',
        SLOW,
        async () => {
            const session = await openSessionOn(
                tableWhere(
                    (state) =>
                        state.machineState === MachineState.OfferingStock &&
                        state.cardInPlay?.drawn === true
                )
            )
            const choices = shareOfferChoices(session.gameState, session.shareOffers)
            expect(choices.treasury.map((choice) => choice.railroadId)).toEqual(
                session.gameState.mostUnsoldOffers()
            )
            expect(choices.yours).toEqual([])
        }
    )

    it('offers nothing to a player who is not offering', async () => {
        const session = await openSessionOn(initialOfferingTable(0))
        expect(shareOfferChoices(session.gameState, session.shareOffers)).toEqual({
            treasury: [],
            yours: []
        })
    })
})
