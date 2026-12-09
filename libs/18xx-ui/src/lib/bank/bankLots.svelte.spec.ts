import { expect, it } from 'vitest'
import { BidBoxAward, type BidBoxRules } from '@tabletop/18xx'
import { TestPlayerId } from '@tabletop/18xx/testing'
import { BidBoxModule } from '../session/bidBoxModule.svelte.js'
import { DescendingSaleModule } from '../session/descendingSaleModule.svelte.js'
import { testSession } from '../session/moduleTestSession.js'
import { OfferAuctionModule } from '../session/offerAuctionModule.svelte.js'
import { SelectionAuctionModule } from '../session/selectionAuctionModule.svelte.js'
import { WaterfallAuctionModule } from '../session/waterfallAuctionModule.svelte.js'
import { historyStateFixture } from '../table/history.fixture.js'
import { bankLotGroups } from './bankLots.js'

const bidBoxRules: BidBoxRules = {
    increment: 5,
    bidsPerTurn: 3,
    tokens: () => 3,
    openingBid: () => 100,
    round: { passing: 'consecutive', nextPlayerOrder: () => [TestPlayerId], soldOut: () => false },
    settlement: {
        schema: BidBoxAward,
        settle: () => ({ lotId: 'M1', boxId: 'minor:1', playerId: TestPlayerId, amount: 0 })
    }
}

it('lists boxed lots by kind with their high or minimum bid, then the title’s own', () => {
    const base = historyStateFixture()
    const state = {
        ...base,
        companies: [
            ...base.companies,
            { id: 'M1', kind: 'minor' },
            { id: 'C1', kind: 'private' },
            { id: 'P1', kind: 'private' }
        ],
        bidBoxes: {
            stacks: [],
            boxes: [
                { boxId: 'minor:1', lotId: 'M1' },
                { boxId: 'concession:1', lotId: 'C1' }
            ],
            bids: [
                { lotId: 'M1', playerId: TestPlayerId, amount: 100 },
                { lotId: 'M1', playerId: 'robin', amount: 110 }
            ]
        }
    }
    const { session } = testSession(state, { bidBoxRules }, [])
    expect(
        bankLotGroups({
            gameState: state,
            companyName: (id) => id,
            presentation: {
                money: (amount) => `$${amount}`,
                bankLots: () => [{ id: 'P1', price: 40 }],
                bankLotHeading: (id) => (id === 'C1' ? 'Concessions' : undefined)
            },
            bidBoxes: new BidBoxModule(session),
            waterfall: new WaterfallAuctionModule(testSession(state, {}, []).session),
            selectionAuction: new SelectionAuctionModule(testSession(state, {}, []).session),
            offers: new OfferAuctionModule(testSession(state, {}, []).session),
            descendingSale: new DescendingSaleModule(testSession(state, {}, []).session)
        })
    ).toEqual([
        { heading: 'Minors', lots: [{ id: 'M1', price: 110, bid: { highBidderId: 'robin' } }] },
        { heading: 'Concessions', lots: [{ id: 'C1', price: 100, bid: 'minimum' }] },
        { heading: 'Privates', lots: [{ id: 'P1', price: 40 }] }
    ])
})
