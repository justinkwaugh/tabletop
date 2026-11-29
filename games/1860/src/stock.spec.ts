import { describe, expect, it } from 'vitest'
import {
    evaluateSharePurchase,
    evaluateShareSale,
    floatedCompaniesInMarketOrder,
    getCompany,
    inReceivership,
    presidentCertificate
} from '@tabletop/18xx'
import { buyablePrivates, privateSaleProceeds, sellablePrivates } from './bankPrivates.js'
import { reservedShareId, CompanyRules1860, StockRules1860, openLayer } from './stock.js'
import { Market1860, marketSpaceIdAt } from './stockMarket.js'
import type { State1860 } from './state.js'
import { edit, kit } from '../test/kit.js'
import {
    companyCash,
    openedWith,
    playerCash,
    running,
    seated,
    setPrice
} from '../test/positions.js'
import { assertExists } from '@tabletop/common'

const p = (playerId: string) => ({ kind: 'player' as const, playerId })

/** The opening with p2 holding the C&N and p3 the IOW, both at 74, in the first stock round. */
function firstStockRound() {
    return openedWith(seated(3))
}

function buy(game: ReturnType<typeof firstStockRound>, playerId: string, certificateId: string) {
    const terms = evaluateSharePurchase(
        game.state,
        { playerId, buyer: p(playerId), certificateId },
        StockRules1860
    )
    if (!terms.details) throw new Error(terms.reason)
    game.act(
        'BuyShares',
        { buyer: p(playerId), certificateId, expectedPrice: terms.details.price },
        playerId
    )
}

function freshStockTurn(
    game: ReturnType<typeof firstStockRound>,
    playerId: string,
    change: (state: State1860) => void = () => {}
) {
    edit(game, (state) => {
        change(state)
        kit.turnFor(state, playerId)
        state.stockRound.turn = {
            acted: false,
            bought: false,
            soldBeforeBuying: false,
            companiesSold: []
        }
    })
}

/** The director buys three more of the company's shares in turns of their own, floating it. */
function floatBy(game: ReturnType<typeof firstStockRound>, playerId: string, companyId: string) {
    for (const share of [1, 2, 3]) {
        freshStockTurn(game, playerId)
        buy(game, playerId, `${companyId}:share:${share}`)
    }
}

describe('companies and layers', () => {
    it('opens the second layer once a first-layer company has operated (LY-2)', () => {
        const game = firstStockRound()
        expect(openLayer(game.state)).toBe(1)
        expect(CompanyRules1860.startMarketSpaces(game.state, 'IWNJ')).toEqual([])
        edit(game, (state) => {
            getCompany(state, 'CN').operated = true
        })
        expect(openLayer(game.state)).toBe(2)
        expect(
            CompanyRules1860.startMarketSpaces(game.state, 'FYN').map(
                (id) => Market1860.space(id).price
            )
        ).toEqual([62, 68, 74, 82])
    })

    it('keeps the reserved share out of sale until its private closes (PV-9)', () => {
        const game = firstStockRound()
        const reserved = reservedShareId('CN')
        expect(reserved).toBeDefined()
        const terms = evaluateSharePurchase(
            game.state,
            { playerId: 'p1', buyer: p('p1'), certificateId: reserved ?? '' },
            StockRules1860
        )
        expect(terms.reason).toMatch(/exchange/)
    })

    it('exchanges a private for its reserved share as no stock action (PV-5)', () => {
        const game = firstStockRound()
        // p3 bought the Cowes Marina in the third auction.
        edit(game, (state) => kit.turnFor(state, 'p3'))
        game.act(
            'ExchangePrivate',
            { privateCompanyId: 'CMH', certificateId: reservedShareId('CN') },
            'p3'
        )
        expect(getCompany(game.state, 'CMH').closed).toBe(true)
        expect(game.state.stockRound.turn.bought).toBe(false)
        expect(game.state.certificates.find((c) => c.id === reservedShareId('CN'))?.owner).toEqual(
            p('p3')
        )
    })

    it('floats at half the shares in players’ hands, with ten times its par and its home tile', () => {
        const game = firstStockRound()
        // p2 holds the C&N director’s share; three more shares float it.
        floatBy(game, 'p2', 'CN')
        expect(getCompany(game.state, 'CN').floated).toBe(true)
        expect(companyCash(game.state, 'CN')).toBe(740)
        expect(game.state.stations.find((s) => s.id === 'CN:home')?.status).toBe('placed')
        // Cowes has no track, so the director lays its tile as the company floats (TR-10).
        expect(game.state.machineState).toBe('LayingHomeTile')
        expect(game.valid('p2')).toContain('LayHomeTile')
    })

    it('stacks a price token as its company floats, not as it takes its par (Flotation)', () => {
        const game = firstStockRound()
        const parOrder = Market1860.order(game.state.stockMarket)
        expect(parOrder).toEqual(['CN', 'IOW'])
        floatBy(game, 'p3', 'IOW')
        floatBy(game, 'p2', 'CN')
        expect(floatedCompaniesInMarketOrder(Market1860, game.state)).toEqual(['IOW', 'CN'])
    })
})

describe('selling shares', () => {
    it('sells a company without a train at half price, unmoved before it operates (SR-6, SR-7)', () => {
        const game = firstStockRound()
        edit(game, (state) => {
            kit.turnFor(state, 'p2')
            const share = state.certificates.find((c) => c.id === 'CN:share:1')
            if (share) {
                share.owner = p('p2')
                delete share.poolId
            }
        })
        const sale = evaluateShareSale(
            game.state,
            { playerId: 'p2', seller: p('p2'), sales: [{ companyId: 'CN', shares: 1 }] },
            StockRules1860
        )
        expect(sale.reason).toBeUndefined()
        expect(sale.details?.proceeds).toBe(37)
    })

    it('moves an operated company one place a share, the first free in the red zone (SR-4)', () => {
        const game = firstStockRound()
        edit(game, (state) => {
            running(state, 'NGStL', 'p1', { price: 166, shares: 6 })
            kit.giveTrain(state, 'NGStL', '2+1')
            kit.turnFor(state, 'p1')
        })
        game.act(
            'SellShares',
            {
                seller: p('p1'),
                sales: [{ companyId: 'NGStL', shares: 3 }],
                expectedProceeds: 3 * 166
            },
            'p1'
        )
        expect(Market1860.companySpace(game.state.stockMarket, 'NGStL').price).toBe(150)
        const sale = game.actions.findLast((action) => action.type === 'SellShares')
        expect(sale?.metadata).toMatchObject({ sales: [{ marketSteps: 2 }] })
    })

    it('puts the company in receivership when its director’s share goes to the pool (SR-11, SR-12)', () => {
        const game = firstStockRound()
        edit(game, (state) => {
            running(state, 'NGStL', 'p1', { price: 62, shares: 2 })
            kit.giveTrain(state, 'NGStL', '2+1')
            for (const id of ['NGStL:share:1', 'NGStL:share:2'])
                Object.assign(state.certificates.find((c) => c.id === id) ?? {}, {
                    owner: { kind: 'bank' },
                    poolId: 'open-market'
                })
            const single = state.certificates.find((c) => c.id === 'NGStL:share:3')
            if (single) {
                single.owner = p('p2')
                delete single.poolId
            }
            kit.turnFor(state, 'p1')
        })
        game.act(
            'SellShares',
            {
                seller: p('p1'),
                sales: [{ companyId: 'NGStL', shares: 2 }],
                expectedProceeds: 2 * 62
            },
            'p1'
        )
        expect(inReceivership(game.state, 'NGStL')).toBe(true)
        // The first player to hold two shares takes the director’s share from the pool.
        edit(game, (state) => kit.turnFor(state, 'p2'))
        buy(game, 'p2', 'NGStL:share:1')
        expect(presidentCertificate(game.state, 'NGStL')?.owner).toEqual(p('p2'))
        expect(inReceivership(game.state, 'NGStL')).toBe(false)
    })
})

describe('privates and the bank', () => {
    it('buys privates back from the bank only after the first stock round (PV-2, SR-13)', () => {
        const game = firstStockRound()
        expect(sellablePrivates(game.state, 'p1')).toEqual([])
        edit(game, (state) => {
            state.stockRound.number = 2
        })
        expect(sellablePrivates(game.state, 'p1')).toEqual(['BHC', 'RPSC'])
        game.act('SellPrivateToBank', { privateCompanyId: 'RPSC' }, 'p1')
        expect(playerCash(game.state, 'p1')).toBe(670 - 160 + 100)
        expect(buyablePrivates(game.state, 'p1')).toEqual([])
        edit(game, (state) => kit.turnFor(state, 'p2'))
        expect(buyablePrivates(game.state, 'p2')).toEqual(['RPSC'])
    })

    it('counts privates at their sale price toward liquidity once SR1 is over', () => {
        const game = firstStockRound()
        // p1 holds the BHC (£30, which sells for nothing) and the RPSC (£130).
        expect(privateSaleProceeds(game.state, 'p1')).toBe(0)
        edit(game, (state) => {
            state.stockRound.completed = true
        })
        expect(privateSaleProceeds(game.state, 'p1')).toBe(100)
        // Out of turn and after the turn's purchase they still count, for the next stock turn.
        edit(game, (state) => {
            state.stockRound = { ...state.stockRound, number: 2, completed: false }
            kit.turnFor(state, 'p2')
            state.stockRound.turn.bought = true
        })
        expect(privateSaleProceeds(game.state, 'p1')).toBe(100)
        freshStockTurn(game, 'p1')
        game.act('SellPrivateToBank', { privateCompanyId: 'RPSC' }, 'p1')
        expect(privateSaleProceeds(game.state, 'p1')).toBe(0)
    })

    it('offers the Fishbourne Ferry from phase 6, closing the other privates (PV-3, PV-4)', () => {
        const game = firstStockRound()
        expect(buyablePrivates(game.state, 'p1')).not.toContain('FFC')
        edit(game, (state) => {
            state.phaseId = '6'
        })
        expect(buyablePrivates(game.state, 'p1')).toContain('FFC')
        game.act('BuyPrivateFromBank', { privateCompanyId: 'FFC' }, 'p1')
        for (const id of ['BHC', 'YHC', 'CMH', 'RPSC'])
            expect(getCompany(game.state, id).closed).toBe(true)
        // The purchase is the turn's buy, which ends it.
        expect(game.state.activePlayerIds).toEqual(['p2'])
        // The reserved shares are now for sale (PV-9).
        expect(
            evaluateSharePurchase(
                game.state,
                { playerId: 'p2', buyer: p('p2'), certificateId: reservedShareId('IOW') ?? '' },
                StockRules1860
            ).details?.price
        ).toBe(74)
    })
})

describe('a purchase ends the stock turn', () => {
    function openSecondLayer(state: State1860) {
        getCompany(state, 'CN').operated = true
    }
    function startFyn(game: ReturnType<typeof firstStockRound>) {
        game.act(
            'StartCompany',
            {
                buyer: p('p2'),
                companyId: 'FYN',
                marketSpaceId: marketSpaceIdAt(62),
                expectedPrice: 124
            },
            'p2'
        )
    }

    it('ends the turn on a purchase rather than wait on an exchange that could have come first', () => {
        const game = firstStockRound()
        freshStockTurn(game, 'p3')
        expect(game.valid('p3')).toContain('ExchangePrivate')
        buy(game, 'p3', 'IOW:share:1')
        expect(game.state.activePlayerIds).not.toEqual(['p3'])
        expect(getCompany(game.state, 'CMH').closed).toBeFalsy()
    })

    it('ends the turn on starting the exchange’s company while the Fishbourne Ferry is not for sale', () => {
        const game = firstStockRound()
        freshStockTurn(game, 'p2', openSecondLayer)
        startFyn(game)
        expect(game.state.activePlayerIds).not.toEqual(['p2'])
    })

    it('keeps the turn open to exchange for the company just started while the ferry is for sale (PV-4)', () => {
        const game = firstStockRound()
        freshStockTurn(game, 'p2', (state) => {
            openSecondLayer(state)
            state.phaseId = '6'
        })
        startFyn(game)
        expect(game.state.activePlayerIds).toEqual(['p2'])
        game.act(
            'ExchangePrivate',
            { privateCompanyId: 'YHC', certificateId: reservedShareId('FYN') },
            'p2'
        )
        expect(getCompany(game.state, 'YHC').closed).toBe(true)
    })

    it('keeps the turn open to exchange a private bought back while the ferry is for sale (PV-4)', () => {
        const game = firstStockRound()
        freshStockTurn(game, 'p1', (state) => {
            state.stockRound.number = 2
        })
        game.act('SellPrivateToBank', { privateCompanyId: 'RPSC' }, 'p1')
        freshStockTurn(game, 'p2', (state) => {
            state.phaseId = '6'
        })
        game.act('BuyPrivateFromBank', { privateCompanyId: 'RPSC' }, 'p2')
        expect(game.state.activePlayerIds).toEqual(['p2'])
        expect(game.valid('p2')).toContain('ExchangePrivate')
    })

    it('keeps the turn open to exchange for a bankrupt company restarted while the ferry is for sale (PV-4, BK-1)', () => {
        const game = firstStockRound()
        edit(game, (state) => {
            running(state, 'IOW', 'p3', { shares: 4 })
            setPrice(state, 'IOW', 7)
            const share = state.certificates.find((c) => c.id === 'IOW:share:3')
            assertExists(share, 'IOW has a third share')
            share.owner = p('p2')
            delete share.poolId
            kit.turnFor(state, 'p3')
            state.stockRound.number = 2
        })
        game.act(
            'SellShares',
            { seller: p('p3'), sales: [{ companyId: 'IOW', shares: 3 }], expectedProceeds: 9 },
            'p3'
        )
        expect(game.state.bankruptIds).toEqual(['IOW'])
        freshStockTurn(game, 'p1', (state) => {
            state.phaseId = '6'
        })
        const [marketSpaceId] = CompanyRules1860.startMarketSpaces(game.state, 'IOW')
        assertExists(marketSpaceId, 'The IOW may start again')
        game.act(
            'StartCompany',
            {
                buyer: p('p1'),
                companyId: 'IOW',
                marketSpaceId,
                expectedPrice: Market1860.space(marketSpaceId).price * 2
            },
            'p1'
        )
        expect(game.state.activePlayerIds).toEqual(['p1'])
        expect(game.valid('p1')).toContain('ExchangePrivate')
    })
})
