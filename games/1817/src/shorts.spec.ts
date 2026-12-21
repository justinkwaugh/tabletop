import { EighteenSeventeenMarket } from './stockMarket.js'
import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    cashOwnedBy,
    createStandingStockInstruction,
    getCompany,
    isGoBankrupt,
    issueShareCertificates,
    openShort,
    openShorts,
    retireCertificates,
    sharesOwned,
    stockCertificateCount,
    stockPositionChange,
    type EighteenXXState
} from '@tabletop/18xx'
import { playExample } from '@tabletop/18xx/scenarios'
import { EighteenSeventeenEndingRules } from './endingRules.js'
import {
    EighteenSeventeenPrivateRules,
    EighteenSeventeenStockRoundRules,
    EighteenSeventeenStockRules
} from './index.js'
import { EighteenSeventeenScenarios } from './scenarios/index.js'
import { passUntil } from '../test/passTurns.js'
import type { EighteenSeventeenState } from './state.js'
import { EighteenSeventeenCompanyMarket, EighteenSeventeenShortSelling } from './index.js'

const casey = { kind: 'player' as const, playerId: 'casey' }
const price = (state: EighteenXXState) =>
    EighteenSeventeenMarket.companySpace(state.stockMarket, 'BA').price
const cash = (state: EighteenXXState, playerId: string) =>
    cashOwnedBy(state, { kind: 'player', playerId })

function setPlayerCash(state: EighteenXXState, playerId: string, amount: number) {
    const account = state.cash.find(
        (cash) => cash.owner.kind === 'player' && cash.owner.playerId === playerId
    )
    assertExists(account, 'The player holds cash')
    account.amount = amount
}

// In the stock round alex acts first, then blair (BA's president), then casey, who holds no BA.
function caseysTurn(prepare: (state: EighteenXXState) => void = () => {}) {
    const play = playExample(EighteenSeventeenScenarios, 'trading', 3, prepare)
    play.act('FinishStockTurn')
    play.act('FinishStockTurn')
    expect(play.state.activePlayerIds).toEqual(['casey'])
    return play
}

describe('a standing instruction watching a presidency', () => {
    const blair = { kind: 'player' as const, playerId: 'blair' }

    // Blair presides over a 10-share BA as casey gains shares, passing alex's one.
    function afterRivalGains(blairsShares: number, caseysShares = blairsShares) {
        const { state } = caseysTurn()
        getCompany(state, 'BA').shareCount = 10
        const issued = blairsShares - sharesOwned(state, 'BA', blair)
        issueShareCertificates(state, 'BA', issued, { owner: blair })
        const standing = createStandingStockInstruction(
            state,
            blair.playerId,
            { kind: 'pass' },
            EighteenSeventeenStockRules
        )
        issueShareCertificates(state, 'BA', caseysShares, { owner: casey })
        return stockPositionChange(
            state,
            standing,
            EighteenSeventeenStockRules,
            EighteenSeventeenPrivateRules
        )
    }

    it('stops at half of a company, as a short can issue a rival past it', () => {
        expect(afterRivalGains(5)).toEqual({ code: 'presidency-threatened', companyId: 'BA' })
    })

    it('carries on with a majority, as the ownership limit holds a rival to a tie', () => {
        expect(afterRivalGains(6)).toBeUndefined()
    })

    it('carries on while casey could not pass blair on a single turn', () => {
        expect(afterRivalGains(5, 4)).toBeUndefined()
    })
})

describe('opening a short', () => {
    it('pays the price, adds a market share and blocks buying the company back that round', () => {
        const play = caseysTurn()
        const before = Number(cash(play.state, 'casey'))
        const drop = EighteenSeventeenStockRoundRules.poolDrop?.(play.state, 'BA')
        expect(play.valid('casey')).toContain('ShortShare')
        play.act('ShortShare', { companyId: 'BA', expectedPrice: price(play.state) })
        expect(cash(play.state, 'casey')).toBe(before + price(play.state))
        expect(sharesOwned(play.state, 'BA', casey)).toBe(-1)
        expect(EighteenSeventeenStockRoundRules.poolDrop?.(play.state, 'BA')).toBe(Number(drop) + 1)
        expect(play.valid('casey')).not.toContain('ShortShare')
        expect(() =>
            play.act('BuyShares', {
                buyer: casey,
                certificateId: 'BA:share:2',
                expectedPrice: price(play.state)
            })
        ).toThrow()
    })

    it('is refused to a holder, after a purchase, and past the company’s limit', () => {
        const play = caseysTurn()
        expect(EighteenSeventeenShortSelling.shortReason(play.state, 'alex', 'BA')).toBeDefined()
        const limited = structuredClone(play.state)
        for (let short = 0; short < 5; short++)
            openShort(
                limited,
                'BA',
                { kind: 'player', playerId: 'blair' },
                EighteenSeventeenCompanyMarket.marketPool(limited)
            )
        expect(EighteenSeventeenShortSelling.shortReason(limited, 'casey', 'BA')).toBe(
            'This company has as many shorts as it may.'
        )
        const tenShares = structuredClone(play.state)
        getCompany(tenShares, 'BA').shareCount = 10
        for (let short = 0; short < 5; short++)
            openShort(
                tenShares,
                'BA',
                { kind: 'player', playerId: 'blair' },
                EighteenSeventeenCompanyMarket.marketPool(tenShares)
            )
        expect(EighteenSeventeenShortSelling.shortReason(tenShares, 'casey', 'BA')).toBeUndefined()
        const fiveShorts: EighteenSeventeenState = { ...tenShares, fiveShorts: true }
        expect(EighteenSeventeenShortSelling.shortReason(fiveShorts, 'casey', 'BA')).toBe(
            'This company has as many shorts as it may.'
        )
        play.act('BuyShares', {
            buyer: casey,
            certificateId: 'BA:share:2',
            expectedPrice: price(play.state)
        })
        expect(EighteenSeventeenShortSelling.shortReason(play.state, 'casey', 'BA')).toBeDefined()
    })
})

describe('closing a short', () => {
    it('retires the bought share with the short, even at the certificate limit', () => {
        const play = caseysTurn((state) => {
            openShort(state, 'BA', casey, EighteenSeventeenCompanyMarket.marketPool(state))
            const toLimit =
                EighteenSeventeenStockRules.certificateLimit(state, casey) -
                stockCertificateCount(state, casey, EighteenSeventeenStockRules)
            const unstarted = state.companies.filter(
                (company) => company.kind === 'major' && !company.started
            )
            for (let index = 0; index < toLimit; index++)
                issueShareCertificates(state, unstarted[index % unstarted.length].id, 1, {
                    owner: casey
                })
        })
        expect(stockCertificateCount(play.state, casey, EighteenSeventeenStockRules)).toBe(
            EighteenSeventeenStockRules.certificateLimit(play.state, casey)
        )
        play.act('BuyShares', {
            buyer: casey,
            certificateId: 'BA:share:2',
            expectedPrice: price(play.state)
        })
        expect(sharesOwned(play.state, 'BA', casey)).toBe(0)
        expect(openShorts(play.state, 'BA')).toEqual([])
        expect(play.state.certificates.find((c) => c.id === 'BA:share:2')).toBeUndefined()
    })
})

describe('dividends on shorts', () => {
    // BA has run for $60 and is about to pay; each named player is short one share.
    function payout(choice: 'pay' | 'half-pay', shorts: Record<string, number>) {
        const play = playExample(EighteenSeventeenScenarios, 'routes', 3, (state) => {
            for (const certificate of state.certificates)
                if (certificate.id === 'BA:share:1') {
                    certificate.owner = { kind: 'bank' }
                    certificate.poolId = 'market'
                }
            for (const [playerId, amount] of Object.entries(shorts)) {
                openShort(
                    state,
                    'BA',
                    { kind: 'player', playerId },
                    EighteenSeventeenCompanyMarket.marketPool(state)
                )
                setPlayerCash(state, playerId, amount)
            }
            state.routeStep = {
                companyId: 'BA',
                result: { companyId: 'BA', routes: [], revenue: 60 }
            }
            state.machineState = 'DistributingEarnings'
        })
        play.act('DistributeEarnings', { companyId: 'BA', choice })
        return play
    }

    it('charges each short holder the dividend per share', () => {
        const play = payout('pay', { casey: 100 })
        expect(cash(play.state, 'casey')).toBe(88)
        expect(play.state.machineState).toBe('BuyingTrains')
    })

    it('charges half the dividend on a half pay', () => {
        const play = payout('half-pay', { casey: 100 })
        expect(cash(play.state, 'casey')).toBe(94)
    })

    it('queues the debts of short holders who cannot pay, from the president in turn order', () => {
        // Blair presides BA; turn order runs alex, blair, casey.
        const play = payout('pay', { alex: 0, casey: 5 })
        expect(cash(play.state, 'casey')).toBe(0)
        expect(play.state.machineState).toBe('RaisingCash')
        expect(play.state.cashCrisis).toEqual({
            debts: [
                { playerId: 'casey', amount: 7 },
                { playerId: 'alex', amount: 12 }
            ],
            continuation: 'BuyingTrains'
        })
        play.act('GoBankrupt', {}, 'casey')
        expect(play.processed.find(isGoBankrupt)?.metadata).not.toHaveProperty('presidedCompanyId')
        expect(play.state.activePlayerIds).toEqual(['alex'])
        play.act('GoBankrupt', {}, 'alex')
        expect(play.state.machineState).toBe('GameOver')
    })
})

describe('the market’s shorts', () => {
    // The market is short one BA share and holds none of its shares.
    function marketShort(state: EighteenXXState) {
        const market = EighteenSeventeenCompanyMarket.marketPool(state)
        const { shareId, shortId } = openShort(state, 'BA', market.owner, market)
        retireCertificates(state, [shareId])
        for (const certificate of state.certificates) {
            if (certificate.id === shortId) certificate.poolId = market.id
            if (certificate.id === 'BA:share:2') {
                certificate.owner = { kind: 'player', playerId: 'alex' }
                delete certificate.poolId
            }
        }
    }

    it('close against a share sold into the market', () => {
        const play = playExample(EighteenSeventeenScenarios, 'trading', 3, marketShort)
        play.act('SellShares', {
            seller: { kind: 'player', playerId: 'alex' },
            sales: [{ companyId: 'BA', shares: 1 }],
            expectedProceeds: price(play.state)
        })
        expect(openShorts(play.state, 'BA')).toEqual([])
    })

    it('stay open when a new short adds a market share', () => {
        const play = caseysTurn(marketShort)
        play.act('ShortShare', { companyId: 'BA', expectedPrice: price(play.state) })
        expect(
            openShorts(
                play.state,
                'BA',
                EighteenSeventeenCompanyMarket.marketPool(play.state).owner
            )
        ).toHaveLength(1)
    })

    it('are bought out of the treasury by the bank as the next stock round begins', () => {
        const play = playExample(EighteenSeventeenScenarios, 'construction', 3, marketShort)
        const treasury = Number(cashOwnedBy(play.state, { kind: 'company', companyId: 'BA' }))
        passUntil(play, (state) => state.machineState === 'StockRound')
        expect(play.state.machineState).toBe('StockRound')
        expect(openShorts(play.state, 'BA')).toEqual([])
        expect(cashOwnedBy(play.state, { kind: 'company', companyId: 'BA' })).toBe(
            treasury + price(play.state)
        )
    })
})

describe('the end of the stock round', () => {
    function finishRound(play: ReturnType<typeof caseysTurn>) {
        while (play.state.machineState === 'StockRound') play.act('FinishStockTurn')
    }

    it('drops a shorted company once more for the extra market share', () => {
        const play = caseysTurn()
        const before = EighteenSeventeenMarket.companySpace(play.state.stockMarket, 'BA')
        play.act('ShortShare', { companyId: 'BA', expectedPrice: price(play.state) })
        finishRound(play)
        expect(EighteenSeventeenMarket.companySpace(play.state.stockMarket, 'BA').id).toBe(
            EighteenSeventeenMarket.move(before.id, 'down', 2).id
        )
    })

    it('moves a company held over 100% up twice with Short Squeeze', () => {
        const play = playExample(EighteenSeventeenScenarios, 'trading', 3, (state) => {
            Object.assign(state, { shortSqueeze: true })
            // Blair and alex end up with three shares each, 120% between them.
            const { shareId } = openShort(
                state,
                'BA',
                casey,
                EighteenSeventeenCompanyMarket.marketPool(state)
            )
            for (const certificate of state.certificates)
                if ([shareId, 'BA:share:2', 'BA:share:3'].includes(certificate.id)) {
                    certificate.owner = {
                        kind: 'player',
                        playerId: certificate.id === 'BA:share:2' ? 'blair' : 'alex'
                    }
                    delete certificate.poolId
                }
        })
        const before = EighteenSeventeenMarket.companySpace(play.state.stockMarket, 'BA')
        finishRound(play)
        expect(EighteenSeventeenMarket.companySpace(play.state.stockMarket, 'BA').id).toBe(
            EighteenSeventeenMarket.move(before.id, 'up', 2).id
        )
    })
})

describe('valuation', () => {
    it('values a short at minus the share price', () => {
        const play = caseysTurn((state) => {
            openShort(state, 'BA', casey, EighteenSeventeenCompanyMarket.marketPool(state))
        })
        const [short] = openShorts(play.state, 'BA')
        expect(EighteenSeventeenEndingRules.certificateItems(play.state, short)[0].value).toBe(
            -price(play.state)
        )
    })
})
