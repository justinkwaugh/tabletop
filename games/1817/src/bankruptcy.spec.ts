import { EighteenSeventeenMarket } from './stockMarket.js'
import { describe, expect, it } from 'vitest'
import { assertExists } from '@tabletop/common'
import {
    cashOwnedBy,
    crisisSales,
    evaluateCrisisSale,
    getCompany,
    isGoBankrupt,
    type EighteenXXState,
    presidentOf
} from '@tabletop/18xx'
import { playExample, type ExamplePlay } from '@tabletop/18xx/scenarios'
import { EighteenSeventeenCashCrisisRules, EighteenSeventeenStockRules } from './index.js'
import { EighteenSeventeenScenarios } from './scenarios/index.js'
import { passUntil } from '../test/passTurns.js'
import { EighteenSeventeenCompanyMarket, EighteenSeventeenSales } from './index.js'

function setCash(state: EighteenXXState, owner: 'company' | 'player', id: string, amount: number) {
    const cash = state.cash.find((cash) =>
        cash.owner.kind === 'company'
            ? owner === 'company' && cash.owner.companyId === id
            : cash.owner.kind === 'player' && owner === 'player' && cash.owner.playerId === id
    )
    assertExists(cash, 'The owner holds cash')
    cash.amount = amount
}

// BA (blair) operates first, then PLE (alex), whose two loans at 10% it cannot pay: the
// company is liquidated and alex owes the $20 interest.
function pleDefaults(prepare: (state: EighteenXXState) => void = () => {}) {
    const play = playExample(EighteenSeventeenScenarios, 'construction', 3, (state) => {
        state.interestRate = 10
        getCompany(state, 'PLE').loans = 2
        setCash(state, 'company', 'PLE', 0)
        setCash(state, 'player', 'alex', 0)
        prepare(state)
    })
    play.act('FinishTrack', { companyId: 'BA' })
    play.act('FinishTrains', { companyId: 'BA' })
    play.act('FinishOperatingTurn', { companyId: 'BA' })
    // At its loan limit and without cash, PLE finishes its train step at once.
    play.act('FinishTrack', { companyId: 'PLE' })
    return play
}

const alex = { kind: 'player' as const, playerId: 'alex' }

const cash = (play: ExamplePlay, playerId: string) =>
    cashOwnedBy(play.state, { kind: 'player', playerId })

describe('a cash crisis', () => {
    it('leaves the president owing the interest a liquidated company could not pay', () => {
        const play = pleDefaults()
        expect(EighteenSeventeenCompanyMarket.isLiquidated(play.state.stockMarket, 'PLE')).toBe(
            true
        )
        expect(play.state.machineState).toBe('RaisingCash')
        expect(play.state.cashCrisis).toEqual({
            debts: [{ playerId: 'alex', amount: 20 }],
            continuation: 'RepayingLoans'
        })
        expect(play.valid('alex')).toEqual(['SellSharesToPay', 'GoBankrupt', 'SetMergerAutopass'])
    })

    it('is settled by selling only as many shares as needed, at no price drop', () => {
        const play = pleDefaults()
        const price = EighteenSeventeenMarket.companySpace(play.state.stockMarket, 'BA').price
        expect(() =>
            play.act('SellSharesToPay', {
                sale: { companyId: 'BA', shares: 2 },
                expectedProceeds: 2 * price
            })
        ).toThrow()
        play.act('SellSharesToPay', {
            sale: { companyId: 'BA', shares: 1 },
            expectedProceeds: price
        })
        expect(play.state.cashCrisis).toBeUndefined()
        expect(cash(play, 'alex')).toBe(price - 20)
        expect(EighteenSeventeenMarket.companySpace(play.state.stockMarket, 'BA').price).toBe(price)
        expect(play.state.machineState).not.toBe('RaisingCash')
    })
})

describe('crisis sales', () => {
    it('may sell a company that has not yet operated', () => {
        const state = structuredClone(pleDefaults().state)
        getCompany(state, 'BA').operated = false
        expect(EighteenSeventeenStockRules.saleTerms(state, 'BA', 1, alex)).toBeTypeOf('string')
        expect(EighteenSeventeenCashCrisisRules.saleTerms(state, 'BA', 1, alex)).toEqual(
            expect.objectContaining({
                price: EighteenSeventeenMarket.companySpace(state.stockMarket, 'BA').price
            })
        )
    })

    it('never passes on a presidency', () => {
        // Alex, in debt, presides BA with two shares; blair holds two others.
        const state = structuredClone(pleDefaults().state)
        for (const certificate of state.certificates)
            if (certificate.companyId === 'BA') {
                if (certificate.kind === 'share' && certificate.president) certificate.owner = alex
                else if (certificate.id === 'BA:share:1' || certificate.id === 'BA:share:2') {
                    certificate.owner = { kind: 'player', playerId: 'blair' }
                    delete certificate.poolId
                }
            }
        expect(
            evaluateCrisisSale(state, EighteenSeventeenCashCrisisRules, 'alex', {
                companyId: 'BA',
                shares: 2
            }).reason
        ).toBe('This sale would pass on a presidency.')
        expect(crisisSales(state, EighteenSeventeenCashCrisisRules, 'alex')).toEqual([])
    })
})

describe('bankruptcy', () => {
    it('records the company a bankrupt player presided over in its operation', () => {
        const play = pleDefaults()
        play.act('GoBankrupt')
        expect(play.processed.find(isGoBankrupt)?.metadata).toMatchObject({
            presidedCompanyId: 'PLE'
        })
    })
    it('takes the player’s shares and cash, liquidates their companies and removes them', () => {
        const play = pleDefaults()
        play.act('GoBankrupt')
        expect(play.state.bankruptPlayerIds).toEqual(['alex'])
        expect(play.state.turnManager.turnOrder).not.toContain('alex')
        expect(presidentOf(play.state, 'PLE')).toBeUndefined()
        expect(presidentOf(play.state, 'BA')).toEqual({
            kind: 'player',
            playerId: 'blair'
        })
        expect(
            play.state.certificates.find((certificate) => certificate.id === 'BA:share:1')
        ).toMatchObject({ owner: { kind: 'bank' }, poolId: 'market' })
        expect(cash(play, 'alex')).toBe(0)
        expect(
            play.state.certificates.some(
                (certificate) =>
                    certificate.owner.kind === 'player' &&
                    certificate.owner.playerId === 'alex' &&
                    certificate.kind === 'share'
            )
        ).toBe(false)
        expect(play.state.machineState).toBe('MergerRound')
        play.act('PassMerger', { companyId: 'BA' })
        passUntil(play, (state) => state.operatingSet?.roundNumber === 2)
        expect(play.state.operatingSet?.companyOrder).toEqual(['BA'])
        expect(play.state.gameEnding).toBeUndefined()
        expect(
            EighteenSeventeenStockRules.certificateLimit(play.state, {
                kind: 'player',
                playerId: 'blair'
            })
        ).toBe(21)
    })

    it('ends the game at once when one player is left', () => {
        const play = pleDefaults((state) => {
            state.bankruptPlayerIds = ['casey']
            state.turnManager.turnOrder = state.turnManager.turnOrder.filter((id) => id !== 'casey')
        })
        play.act('GoBankrupt')
        expect(play.state.gameEnding).toEqual({ reason: 'Bankruptcy' })
        expect(play.state.machineState).toBe('GameOver')
    })
})

describe('a bankrupt president’s companies', () => {
    it('are liquidated in operating order, and later auctioned from the player after them', () => {
        const play = playExample(EighteenSeventeenScenarios, 'construction', 3, (state) => {
            for (const certificate of state.certificates)
                if (
                    certificate.kind === 'share' &&
                    certificate.companyId === 'PLE' &&
                    certificate.president
                ) {
                    certificate.owner = { kind: 'player', playerId: 'blair' }
                    delete certificate.poolId
                }
        })
        const state = structuredClone(play.state)
        expect(EighteenSeventeenMarket.order(state.stockMarket).indexOf('BA')).toBeLessThan(
            EighteenSeventeenMarket.order(state.stockMarket).indexOf('PLE')
        )
        const elimination = EighteenSeventeenCashCrisisRules.elimination
        assertExists(elimination, '1817 eliminates a bankrupt player')
        const record = elimination.eliminate(state, 'blair')
        expect(record.liquidatedCompanyIds).toEqual(['BA', 'PLE'])
        expect(presidentOf(state, 'BA')).toBeUndefined()
        expect(state.turnManager.turnOrder).toEqual(['alex', 'blair', 'casey'])
        expect(EighteenSeventeenSales.biddingOrder(state, 'BA')).toEqual(['casey', 'alex', 'blair'])
    })
})
