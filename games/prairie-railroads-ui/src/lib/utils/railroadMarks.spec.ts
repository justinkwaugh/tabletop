import { afterEach, describe, expect, it, vi } from 'vitest'
import { assertExists } from '@tabletop/common'
import { RAILROADS } from '@tabletop/prairie-railroads'
import {
    disposeSessions,
    initialOfferingTable,
    openSessionOn,
    railroadChoiceTable,
    shareOfferTable
} from '$lib/testing/sessionHarness.js'
import { railroadActing, railroadChoice } from './railroadMarks.js'

afterEach(() => disposeSessions())

const SLOW = { timeout: 60_000 }

describe('the railroad acting now', () => {
    it('is the railroad up for auction, and no other', async () => {
        const session = await openSessionOn(initialOfferingTable(1))
        const auction = session.gameState.auction
        assertExists(auction, 'An auction is open')
        expect(
            RAILROADS.map((railroad) => railroad.id).filter((id) => railroadActing(session, id))
        ).toEqual([auction.railroadId])
    })

    it('is the railroad building once one is picked', SLOW, async () => {
        const session = await openSessionOn(railroadChoiceTable())
        const [first] = session.railroadChoices
        session.selectRailroad(first)
        expect(
            RAILROADS.map((railroad) => railroad.id).filter((id) => railroadActing(session, id))
        ).toEqual([first])
    })
})

describe('a railroad to pick', () => {
    it(
        'is each railroad the player may build with, named "Choose", and a press picks it',
        SLOW,
        async () => {
            const session = await openSessionOn(railroadChoiceTable())
            const choices = session.railroadChoices
            expect(choices.length).toBeGreaterThan(1)
            for (const railroad of RAILROADS) {
                const choice = railroadChoice(session, railroad.id)
                expect(choice?.label).toBe(
                    choices.includes(railroad.id) ? `Choose ${railroad.shortName}` : undefined
                )
            }
            const select = vi.spyOn(session, 'selectRailroad')
            railroadChoice(session, choices[0])?.onchoose()
            expect(select).toHaveBeenCalledWith(choices[0])
        }
    )

    it(
        'is each railroad with a treasury share to offer, and not the player’s own shares',
        SLOW,
        async () => {
            const session = await openSessionOn(shareOfferTable())
            const treasury = session.shareOffers
                .filter((offer) => !offer.ownShare)
                .map((offer) => offer.railroadId)
            for (const railroad of RAILROADS) {
                expect(railroadChoice(session, railroad.id)?.label).toBe(
                    treasury.includes(railroad.id)
                        ? `Offer a ${railroad.shortName} share`
                        : undefined
                )
            }
            const offer = vi.spyOn(session, 'offerShare')
            railroadChoice(session, treasury[0])?.onchoose()
            expect(offer).toHaveBeenCalledWith(treasury[0], false)
        }
    )
})
