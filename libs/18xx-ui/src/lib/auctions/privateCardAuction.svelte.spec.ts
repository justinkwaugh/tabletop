import { describe, expect, it } from 'vitest'
import { AuctionType, Color, type SimpleAuction } from '@tabletop/common'
import type {
    DescendingSale,
    OfferPileAuction,
    SelectionAuction,
    SelectionAuctionState,
    WaterfallAuction
} from '@tabletop/18xx'
import { minimalPlayState, TestPlayerId } from '@tabletop/18xx/testing'
import { moneyFormat } from '../presentation/money.js'
import { DescendingSaleModule } from '../session/descendingSaleModule.svelte.js'
import { testSession } from '../session/moduleTestSession.js'
import { OfferAuctionModule } from '../session/offerAuctionModule.svelte.js'
import { SelectionAuctionModule } from '../session/selectionAuctionModule.svelte.js'
import { WaterfallAuctionModule } from '../session/waterfallAuctionModule.svelte.js'
import {
    cardAwaitsBids,
    cardBid,
    cardBids,
    cardBidToggle,
    cardButtons,
    cardLeader,
    type CardAuctions
} from './privateCardAuction.js'

const Other = 'blake'
const players = [TestPlayerId, Other, 'casey', 'drew']
const lots = () => [
    { id: 'A', name: 'A', price: 20 },
    { id: 'B', name: 'B', price: 30 },
    { id: 'C', name: 'C', price: 40 }
]
const common = { lots, increment: 5, award: () => {} }
const rules = {
    auctionRules: {
        ...common,
        bidOrder: 'clockwise-from-highest' as const,
        incomePayments: () => []
    },
    selectionAuctionRules: {
        ...common,
        nominationLotIds: (state: SelectionAuctionState) =>
            state.selectionAuction?.remainingLotIds ?? [],
        passingWhileNominating: () => true,
        openingBid: () => 10,
        closeUnsold: () => {}
    },
    offerAuctionRules: { ...common, incomePayments: () => [], firstStockOrder: () => players },
    descendingSaleRules: { lots, floor: () => 10, reduction: 5, award: () => {}, income: () => [] }
}

type Auction = {
    openingAuction?: WaterfallAuction
    selectionAuction?: SelectionAuction
    offerAuction?: OfferPileAuction
    descendingSale?: DescendingSale
}

function cards(auction: Auction, valid: string[], cash = 100, titleRules = rules) {
    const { session, applied } = testSession(
        {
            ...minimalPlayState(),
            players: players.map((playerId) => ({ playerId, color: Color.Blue })),
            cash: [
                { owner: { kind: 'bank' as const }, amount: 'unlimited' as const },
                ...players.map((playerId) => ({
                    owner: { kind: 'player' as const, playerId },
                    amount: cash
                }))
            ],
            machineState: auction.descendingSale ? 'DescendingSale' : 'Auction',
            ...auction
        },
        titleRules,
        valid
    )
    const auctions: CardAuctions = {
        myPlayer: { id: TestPlayerId },
        companyName: (id) => `Private ${id}`,
        presentation: { money: moneyFormat('$') },
        waterfall: new WaterfallAuctionModule(session),
        selectionAuction: new SelectionAuctionModule(session),
        offers: new OfferAuctionModule(session),
        descendingSale: new DescendingSaleModule(session)
    }
    return { auctions, applied }
}

const biddingAmong = (bids: Record<string, number | undefined>): SimpleAuction => {
    const highBid = Math.max(0, ...Object.values(bids).map((bid) => bid ?? 0))
    return {
        id: 'auction',
        type: AuctionType.Simple,
        ...(highBid ? { highBid } : {}),
        participants: Object.entries(bids).map(([playerId, bid]) => ({
            playerId,
            passed: false,
            ...(bid === undefined ? {} : { bid })
        }))
    }
}
const waterfall = (progress: Partial<WaterfallAuction> = {}) => ({
    openingAuction: {
        remainingLotIds: ['A', 'B', 'C'],
        reservations: [],
        nextPlayerId: TestPlayerId,
        passedPlayerIds: [],
        discount: 0,
        awards: [],
        completed: false,
        ...progress
    }
})
const selection = (progress: Partial<SelectionAuction> = {}) => ({
    selectionAuction: {
        remainingLotIds: ['A', 'B'],
        nominatorId: TestPlayerId,
        passedPlayerIds: [],
        awards: [],
        closedLotIds: [],
        completed: false,
        ...progress
    }
})
const offer = (progress: Partial<OfferPileAuction> = {}) => ({
    offerAuction: {
        piles: players.map((playerId, index) => ({
            playerId,
            lotIds: [['A'], ['B'], ['C'], []][index]
        })),
        auctioneerId: TestPlayerId,
        awards: [],
        incomePayments: 0,
        stalled: false,
        completed: false,
        ...progress
    }
})

it('has nothing to offer with no auction under way', () => {
    const { auctions } = cards({}, ['BuyShares'])
    expect(cardBids(auctions, 'A')).toEqual([])
    expect(cardBidToggle(auctions, 'A')).toBeUndefined()
    expect(cardBid(auctions, 'A')).toBeUndefined()
    expect(cardLeader(auctions, 'A')).toBeUndefined()
    expect(cardButtons(auctions, 'A')).toEqual([])
    expect(cardAwaitsBids(auctions, 'A')).toBe(false)
})

describe('in a waterfall auction', () => {
    const onTurn = ['PassAuction', 'BuyAuctionLot', 'ReserveBid']
    const bids = [
        { playerId: Other, lotId: 'B', amount: 35 },
        { playerId: 'casey', lotId: 'B', amount: 40 }
    ]

    it('awaits bids on the lots it bids on, not the one it buys', () => {
        const { auctions } = cards(waterfall({ reservations: bids }), onTurn)
        expect(['A', 'B', 'C'].map((id) => cardAwaitsBids(auctions, id))).toEqual([
            false,
            false,
            true
        ])
    })
    it('lists the bids on a contested private, and awaits them on the rest', () => {
        const contest = waterfall({
            remainingLotIds: ['B', 'C'],
            bidding: {
                lotId: 'B',
                playerId: TestPlayerId,
                auction: biddingAmong({ [TestPlayerId]: 35, [Other]: 40 })
            }
        })
        const { auctions } = cards(contest, [])
        expect(['A', 'B', 'C'].map((id) => cardAwaitsBids(auctions, id))).toEqual([
            false,
            false,
            true
        ])
    })
    it('buys the cheapest private and bids on the others', async () => {
        const { auctions, applied } = cards(waterfall(), onTurn)
        expect(cardBidToggle(auctions, 'A')).toBeUndefined()
        const [buy] = cardButtons(auctions, 'A')
        expect(buy).toMatchObject({ name: 'Buy Private A for $20', disabled: false })
        expect(cardButtons(auctions, 'B')).toEqual([])
        await buy.click()
        expect(applied).toMatchObject([{ type: 'BuyAuctionLot', lotId: 'A' }])
    })
    it('opens a bid, changes it, and sends it as one action', async () => {
        const { auctions, applied } = cards(waterfall({ reservations: bids }), onTurn)
        expect(cardBids(auctions, 'B').map(({ amount }) => amount)).toEqual([40, 35])
        expect(cardBid(auctions, 'B')).toBeUndefined()
        cardBidToggle(auctions, 'B')?.toggle()
        expect(cardBidToggle(auctions, 'B')?.open).toBe(true)
        expect(cardBid(auctions, 'B')).toMatchObject({ amount: 45, increment: 5 })
        expect(cardBid(auctions, 'C')).toBeUndefined()
        cardBid(auctions, 'B')?.onChange(50)
        await cardBid(auctions, 'B')?.onBid()
        expect(applied).toMatchObject([{ type: 'ReserveBid', lotId: 'B', amount: 50 }])
    })
    it('closes an open bid', () => {
        const { auctions } = cards(waterfall(), onTurn)
        cardBidToggle(auctions, 'B')?.toggle()
        cardBidToggle(auctions, 'B')?.toggle()
        expect(cardBid(auctions, 'B')).toBeUndefined()
    })
    it('offers no bid the player cannot afford, and nothing off turn', () => {
        expect(cardBidToggle(cards(waterfall(), onTurn, 30).auctions, 'B')).toBeUndefined()
        const { auctions } = cards(waterfall({ reservations: bids }), [])
        expect(cardBidToggle(auctions, 'B')).toBeUndefined()
        expect(cardButtons(auctions, 'A')).toEqual([])
        expect(cardBids(auctions, 'B')).toHaveLength(2)
    })
    it('raises or passes on the contested private alone', async () => {
        const contest = waterfall({
            remainingLotIds: ['B', 'C'],
            bidding: {
                lotId: 'B',
                playerId: TestPlayerId,
                auction: biddingAmong({ [TestPlayerId]: 35, [Other]: 40 })
            }
        })
        const { auctions, applied } = cards(contest, onTurn)
        expect(cardLeader(auctions, 'B')).toEqual({
            label: 'High bidder',
            playerId: Other,
            bid: 40
        })
        expect(cardLeader(auctions, 'C')).toBeUndefined()
        expect(cardBid(auctions, 'C')).toBeUndefined()
        expect(cardBidToggle(auctions, 'C')).toBeUndefined()
        expect(cardBid(auctions, 'B')).toMatchObject({ amount: 45, canPass: true })
        await cardBid(auctions, 'B')?.onBid()
        await cardBid(auctions, 'B')?.onPass?.()
        expect(applied).toMatchObject([
            { type: 'RaiseAuctionBid', lotId: 'B', amount: 45 },
            { type: 'PassAuction' }
        ])
    })
})

describe('in a selection auction', () => {
    it('awaits bids on the privates still to sell', () => {
        const { auctions } = cards(selection(), [])
        expect(['A', 'B', 'C'].map((id) => cardAwaitsBids(auctions, id))).toEqual([
            true,
            true,
            false
        ])
    })
    it('awaits none on a private that must wait its turn to be put up', () => {
        const inOrder = {
            ...rules,
            selectionAuctionRules: {
                ...rules.selectionAuctionRules,
                nominationLotIds: (state: SelectionAuctionState) =>
                    state.selectionAuction?.remainingLotIds.slice(0, 1) ?? []
            }
        }
        const { auctions } = cards(selection(), [], 100, inOrder)
        expect(['A', 'B'].map((id) => cardAwaitsBids(auctions, id))).toEqual([true, false])
    })
    it('lists the bids on the private put up', () => {
        const bidding = {
            lotId: 'B',
            nominatorId: Other,
            auction: biddingAmong({ [TestPlayerId]: undefined, [Other]: 10 })
        }
        const { auctions } = cards(selection({ bidding }), [])
        expect(['A', 'B'].map((id) => cardAwaitsBids(auctions, id))).toEqual([true, false])
    })
    it('nominates a private at its opening bid', async () => {
        const { auctions, applied } = cards(selection(), ['NominateLot'])
        expect(cardBidToggle(auctions, 'C')).toBeUndefined()
        cardBidToggle(auctions, 'B')?.toggle()
        expect(cardBid(auctions, 'B')).toMatchObject({ amount: 10 })
        expect(cardBid(auctions, 'A')).toBeUndefined()
        await cardBid(auctions, 'B')?.onBid()
        expect(applied).toMatchObject([{ type: 'NominateLot', lotId: 'B', amount: 10 }])
    })
    it('bids on the private nominated, and opens no other', async () => {
        const bidding = {
            lotId: 'B',
            nominatorId: Other,
            auction: biddingAmong({ [TestPlayerId]: undefined, [Other]: 10 })
        }
        const { auctions, applied } = cards(selection({ bidding }), [
            'BidForLot',
            'PassSelectionAuction'
        ])
        expect(cardBidToggle(auctions, 'A')).toBeUndefined()
        expect(cardBid(auctions, 'A')).toBeUndefined()
        expect(cardBids(auctions, 'B')).toEqual([{ playerId: Other, amount: 10 }])
        expect(cardLeader(auctions, 'B')).toMatchObject({ playerId: Other, bid: 10 })
        expect(cardBid(auctions, 'B')).toMatchObject({ amount: 15, canPass: true })
        cardBid(auctions, 'B')?.onChange(25)
        await cardBid(auctions, 'B')?.onBid()
        expect(applied).toMatchObject([{ type: 'BidForLot', lotId: 'B', amount: 25 }])
    })
})

describe('in an offer auction', () => {
    const bidding = (bids: Record<string, number | undefined>) => ({
        lotId: 'B',
        playerId: TestPlayerId,
        firstPassed: false,
        auction: biddingAmong(bids)
    })

    it('offers a private of the player’s own', async () => {
        const { auctions, applied } = cards(offer(), ['OfferAuctionLot'])
        expect(cardButtons(auctions, 'B')).toEqual([])
        const [button] = cardButtons(auctions, 'A')
        expect(button).toMatchObject({ label: 'Offer', name: 'Offer Private A', disabled: false })
        await button.click()
        expect(applied).toMatchObject([{ type: 'OfferAuctionLot', lotId: 'A' }])
    })
    it('names who offered a private until it has a bid', () => {
        const unbid = offer({
            auctioneerId: 'drew',
            bidding: bidding({ [TestPlayerId]: undefined })
        })
        const { auctions } = cards(unbid, ['PassAuction'])
        expect(cardLeader(auctions, 'B')).toEqual({ label: 'Offered by', playerId: 'drew' })
        expect(cardButtons(auctions, 'A')).toEqual([])
    })
    it('awaits bids on the private offered alone, until it has one', () => {
        const unbid = offer({ bidding: bidding({ [TestPlayerId]: undefined }) })
        const { auctions } = cards(unbid, [])
        expect(['A', 'B'].map((id) => cardAwaitsBids(auctions, id))).toEqual([false, true])
        const bid = offer({ bidding: bidding({ [Other]: 35 }) })
        expect(cardAwaitsBids(cards(bid, []).auctions, 'B')).toBe(false)
        expect(cardAwaitsBids(cards(offer(), []).auctions, 'A')).toBe(false)
    })
    it('bids its smallest amount without staging it first', async () => {
        const bid = offer({
            auctioneerId: 'drew',
            bidding: bidding({ [TestPlayerId]: undefined, [Other]: 35 })
        })
        const { auctions, applied } = cards(bid, ['PassAuction'])
        expect(cardBid(auctions, 'B')).toMatchObject({ amount: 40, canPass: true, cash: 100 })
        await cardBid(auctions, 'B')?.onBid()
        expect(applied).toMatchObject([{ type: 'BidOnAuctionLot', lotId: 'B', amount: 40 }])
    })
    it('drops a staged bid to pass', async () => {
        const bid = offer({ auctioneerId: 'drew', bidding: bidding({ [Other]: 35 }) })
        const { auctions, applied } = cards(bid, ['PassAuction'])
        cardBid(auctions, 'B')?.onChange(45)
        expect(cardBid(auctions, 'B')?.amount).toBe(45)
        await cardBid(auctions, 'B')?.onPass?.()
        expect(applied).toMatchObject([{ type: 'PassAuction' }])
    })
})

describe('in a sale at falling prices', () => {
    const sale = (prices: Record<string, number>) => ({
        descendingSale: {
            prices,
            playerId: TestPlayerId,
            passedPlayerIds: [],
            awards: [],
            completed: false
        }
    })

    it('buys a private or lowers its price', async () => {
        const { auctions, applied } = cards(sale({ A: 20 }), ['BuyLotAtPrice', 'LowerLotPrice'])
        const [buy, lower] = cardButtons(auctions, 'A')
        expect([buy.label, lower.label]).toEqual(['Buy for $20', '−$5'])
        await buy.click()
        await lower.click()
        expect(applied).toMatchObject([{ type: 'BuyLotAtPrice' }, { type: 'LowerLotPrice' }])
        expect(cardButtons(auctions, 'B')).toEqual([])
    })
    it('awaits no bids', () => {
        const { auctions } = cards(sale({ A: 20 }), [])
        expect(cardAwaitsBids(auctions, 'A')).toBe(false)
    })
    it('lowers no price at its floor, and shows what a cut there would have been', () => {
        const { auctions } = cards(sale({ A: 10 }), ['BuyLotAtPrice', 'LowerLotPrice'])
        expect(cardButtons(auctions, 'A')[1]).toMatchObject({ label: '−$5', disabled: true })
    })
})
