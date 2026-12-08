import { describe, expect, it } from 'vitest'
import { companyCharters } from '../company/companyCharters.js'
import { sameOwner } from '../finance/finance.js'
import {
    TestCompanyId,
    TestPlayerId,
    minimalPlayState,
    minimalPrivateRules,
    minimalStockRules
} from '../testing/index.js'
import type {
    BuyStockInstruction,
    StandingStockInstruction,
    StockInstructionRules
} from './stockInstruction.js'
import { createStandingStockInstruction, stockPositionChange } from './stockInstructionSnapshot.js'
import { evaluateStockInstruction } from './stockInstructionEvaluation.js'
import type { StockRules } from './stockRules.js'
import type { StockState } from './stockState.js'
import type { PrivateExchangeTerms, PrivateRules } from '../privates/privateRules.js'

const owner = { kind: 'player', playerId: TestPlayerId } as const
const rival = { kind: 'player', playerId: 'blair' } as const

function share(id: string, holder: typeof owner | typeof rival) {
    return { id, companyId: TestCompanyId, kind: 'share' as const, shares: 1, owner: holder }
}

function contested(): StockState {
    const state = minimalPlayState()
    state.players.push({ playerId: rival.playerId, color: state.players[0].color })
    state.companies[0].started = true
    state.companies[0].president = owner
    state.certificates.push(
        share('o1', owner),
        share('o2', owner),
        share('o3', owner),
        share('r1', rival),
        share('r2', rival)
    )
    return state
}

function withHooks(instructions: StockInstructionRules): StockRules {
    return { ...minimalStockRules, instructions }
}

function positionChange(
    state: StockState,
    standing: StandingStockInstruction,
    rules: StockRules = minimalStockRules,
    privateRules: Pick<PrivateRules, 'exchangeTerms'> = minimalPrivateRules
) {
    return stockPositionChange(state, standing, rules, privateRules)
}

describe('standing instruction title hooks', () => {
    it('records a title snapshot beside the family snapshot', () => {
        const state = contested()
        const rules = withHooks({ titleSnapshot: () => ({ loans: 2, phase: '3' }) })
        const standing = createStandingStockInstruction(
            state,
            TestPlayerId,
            { kind: 'pass' },
            rules
        )
        expect(standing.titleSnapshot).toEqual({ loans: 2, phase: '3' })
        expect(standing.snapshot.map((row) => row.companyId)).toEqual([TestCompanyId])
        expect(
            createStandingStockInstruction(state, TestPlayerId, { kind: 'pass' }, minimalStockRules)
        ).not.toHaveProperty('titleSnapshot')
    })

    it('lets a title decide when a presidency is secure', () => {
        const state = contested()
        const standing = createStandingStockInstruction(
            state,
            TestPlayerId,
            { kind: 'pass' },
            minimalStockRules
        )
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing)).toEqual({
            code: 'presidency-threatened',
            companyId: TestCompanyId
        })
        const secure = withHooks({ securePresidency: () => true })
        expect(positionChange(state, standing, secure)).toBeUndefined()
    })

    it('treats exactly half of a company as a secure presidency', () => {
        const state = contested()
        state.companies[0].shareCount = 6
        const standing = createStandingStockInstruction(
            state,
            TestPlayerId,
            { kind: 'pass' },
            minimalStockRules
        )
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing)).toBeUndefined()
    })

    const threatened = { code: 'presidency-threatened', companyId: TestCompanyId }

    function passing(state: StockState, rules: StockRules = minimalStockRules) {
        return createStandingStockInstruction(state, TestPlayerId, { kind: 'pass' }, rules)
    }

    it('carries on while no rival could pass the president on their next turn', () => {
        const state = contested()
        state.certificates.push(share('o4', owner))
        const standing = passing(state)
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing)).toBeUndefined()
        state.certificates.push(share('r4', rival))
        expect(positionChange(state, standing)).toEqual(threatened)
    })

    it('reaches as far as the largest certificate a rival could buy', () => {
        const state = contested()
        state.certificates.push(share('o4', owner), {
            ...share('d1', owner),
            shares: 2,
            owner: { kind: 'bank' },
            poolId: 'market'
        })
        const standing = passing(state)
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing)).toEqual(threatened)
    })

    it('reaches without bound where a rival may buy further shares in a turn', () => {
        const state = contested()
        state.certificatePools.push({ id: 'market', owner: { kind: 'bank' } })
        state.certificates.push(share('o4', owner))
        const multipleBuys = (allows: boolean): StockRules => ({
            ...minimalStockRules,
            multipleBuys: {
                allowsAnother: (_, certificate, __, buyer) =>
                    allows && certificate.poolId === 'market' && sameOwner(buyer, rival)
            }
        })
        const standing = passing(state)
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing, multipleBuys(false))).toBeUndefined()
        expect(positionChange(state, standing, multipleBuys(true))).toEqual(threatened)
    })

    it('asks whether the rival, not the president, may buy further shares', () => {
        const state = contested()
        state.certificatePools.push({ id: 'market', owner: { kind: 'bank' } })
        state.certificates.push(share('o4', owner))
        const presidentOnly: StockRules = {
            ...minimalStockRules,
            multipleBuys: { allowsAnother: (_, __, ___, buyer) => sameOwner(buyer, owner) }
        }
        const standing = passing(state)
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing, presidentOnly)).toBeUndefined()
    })

    function exchanging(stockAction: PrivateExchangeTerms['stockAction']) {
        const state = contested()
        state.companies.push({ id: 'P', kind: 'private' })
        state.certificates.push(
            share('o4', owner),
            { id: 'P', companyId: 'P', kind: 'private', owner: rival },
            { ...share('x1', owner), owner: { kind: 'bank' }, poolId: 'reserve' }
        )
        const privateRules: Pick<PrivateRules, 'exchangeTerms'> = {
            exchangeTerms: () => ({
                certificateIds: ['x1'],
                timing: 'any-turn',
                stockAction,
                ownershipLimit: 'ordinary'
            })
        }
        const rules: StockRules = {
            ...minimalStockRules,
            charters: companyCharters(() => ({
                shareCounts: { [TestCompanyId]: 10 },
                privateRevenues: { P: 0 }
            }))
        }
        const standing = passing(state, rules)
        state.certificates.push(share('r3', rival))
        return positionChange(state, standing, rules, privateRules)
    }

    it('adds a share a rival may take for a private beside the turn’s purchase', () => {
        expect(exchanging('none')).toEqual(threatened)
        expect(exchanging('additional')).toEqual(threatened)
    })

    it('counts a private exchanged as the turn’s purchase in place of buying', () => {
        expect(exchanging('purchase')).toBeUndefined()
    })

    function buying(
        state: StockState,
        companyId: string,
        until: BuyStockInstruction['until']
    ): StandingStockInstruction {
        return createStandingStockInstruction(
            state,
            TestPlayerId,
            { kind: 'buy', companyId, preferredPoolId: 'market', until, thenPass: true },
            minimalStockRules
        )
    }

    it('keeps buying a threatened target until its goal is met', () => {
        const state = contested()
        const standing = buying(state, TestCompanyId, { kind: 'shares', count: 4 })
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing)).toBeUndefined()
        state.stockRound.turn.bought = true
        expect(
            evaluateStockInstruction(state, standing, minimalStockRules, minimalPrivateRules, [
                'FinishStockTurn'
            ])
        ).toEqual({ kind: 'pass' })
        state.certificates.push(share('o4', owner), share('r4', rival))
        expect(positionChange(state, standing)).toEqual(threatened)
        expect(
            evaluateStockInstruction(state, standing, minimalStockRules, minimalPrivateRules, [
                'FinishStockTurn'
            ])
        ).toEqual({ kind: 'stop', reason: threatened })
    })

    it('keeps buying a threatened target until it floats', () => {
        const state = contested()
        const standing = buying(state, TestCompanyId, { kind: 'floated' })
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing)).toBeUndefined()
        state.companies[0].floated = true
        expect(positionChange(state, standing)).toEqual(threatened)
    })

    it('stops buying one company when another presidency is threatened', () => {
        const state = contested()
        state.companies.push({ id: 'S', kind: 'major', shareCount: 10 })
        const standing = buying(state, 'S', { kind: 'shares', count: 2 })
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing)).toEqual(threatened)
    })

    it('lets a title wrap the family cancel rules', () => {
        const state = contested()
        const rules = withHooks({
            titleSnapshot: () => ({ loans: 0 }),
            positionChange: (current, standing, family) =>
                current.companies[0].closed
                    ? { code: 'title', key: 'company-closed', companyId: TestCompanyId }
                    : standing.titleSnapshot?.loans === 0
                      ? family()
                      : { code: 'title', key: 'loans-changed' }
        })
        const standing = createStandingStockInstruction(
            state,
            TestPlayerId,
            { kind: 'pass' },
            rules
        )
        expect(positionChange(state, standing, rules)).toBeUndefined()
        state.certificates.push(share('r3', rival))
        expect(positionChange(state, standing, rules)).toEqual({
            code: 'presidency-threatened',
            companyId: TestCompanyId
        })
        state.companies[0].closed = true
        expect(positionChange(state, standing, rules)).toEqual({
            code: 'title',
            key: 'company-closed',
            companyId: TestCompanyId
        })
    })
})
