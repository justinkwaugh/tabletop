import { stateWith } from '../game/stateWith.js'
import { companyShareCount } from '../company/companyCharters.js'
import { isOperatingStep } from '../operating/operatingSteps.js'
import { allPlayersPassed } from '../stock/stockRoundRules.js'
import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import {
    copyFinances,
    getCompany,
    presidentOf,
    privateOwner,
    sameOwner,
    sharesOwned
} from '../finance/finance.js'
import { exchangeCertificate } from '../finance/certificateExchange.js'
import { grantOwnershipLimitExemption } from '../company/companyState.js'
import { PresidencyChange, evaluatePresidency, applyPresidencyChange } from '../stock/presidency.js'
import { presidencyExchangeTerms, type StockRules } from '../stock/stockRules.js'
import type { StockState } from '../stock/stockState.js'
import { closePrivate } from './privateCompany.js'
import type { PrivateExchangeTerms, PrivateRules, PrivateState } from './privateRules.js'

export type PrivateExchangeRequest = {
    playerId: string
    privateCompanyId: string
    certificateId: string
}
export const PrivateExchangeDetails = Type.Object(
    {
        privateCompanyId: Type.String(),
        certificateId: Type.String(),
        companyId: Type.String(),
        shares: Type.Integer({ minimum: 1 }),
        exemptOwnershipLimit: Type.Boolean(),
        stockAction: Type.Union([
            Type.Literal('additional'),
            Type.Literal('none'),
            Type.Literal('purchase')
        ]),
        presidency: Type.Optional(PresidencyChange)
    },
    { additionalProperties: false }
)
export type PrivateExchangeDetails = Type.Static<typeof PrivateExchangeDetails>
export type PrivateExchangeResult =
    { details: PrivateExchangeDetails; reason?: never } | { details?: never; reason: string }

function endsAtTurnPurchase(terms: PrivateExchangeTerms): boolean {
    return terms.stockAction === 'purchase' || terms.timing === 'own-stock-turn-before-purchase'
}

export function evaluatePrivateExchange(
    state: PrivateState,
    request: PrivateExchangeRequest,
    rules: PrivateRules,
    stockRules: StockRules
): PrivateExchangeResult {
    const company = state.companies.find((item) => item.id === request.privateCompanyId)
    if (!company || company.kind !== 'private' || company.closed)
        return { reason: 'This private is closed or unavailable.' }
    const owner = privateOwner(state, company.id)
    if (!owner || owner.kind !== 'player' || owner.playerId !== request.playerId)
        return { reason: 'Only the owning player may exchange this private.' }
    const terms = rules.exchangeTerms(state, company.id)
    if (!terms || !terms.certificateIds.includes(request.certificateId))
        return { reason: 'This share is not available for this private exchange.' }
    if (
        state.machineState !== 'StockRound' &&
        state.machineState !== 'FundingTrain' &&
        !isOperatingStep(state.machineState)
    )
        return { reason: 'Resolve the current obligation before exchanging.' }
    if (
        state.machineState === 'StockRound' &&
        (state.stockRound.completed || allPlayersPassed(state))
    )
        return { reason: 'The stock round has completed.' }
    if (
        terms.timing !== 'any-turn' &&
        (state.machineState !== 'StockRound' || state.activePlayerIds[0] !== request.playerId)
    )
        return { reason: 'Exchange during your own stock turn.' }
    if (
        endsAtTurnPurchase(terms) &&
        state.machineState === 'StockRound' &&
        state.stockRound.turn.bought
    )
        return { reason: 'The turn’s purchase has been made.' }
    const certificate = state.certificates.find((item) => item.id === request.certificateId)
    if (!certificate || certificate.kind !== 'share' || sameOwner(certificate.owner, owner))
        return { reason: 'This share is unavailable.' }
    const target = getCompany(state, certificate.companyId)
    if (target.closed) return { reason: 'The railway is closed.' }
    const shareCount = companyShareCount(state, stockRules.charters, target.id)
    assertExists(shareCount, 'Exchange shares require a share count')
    if (
        terms.ownershipLimit === 'ordinary' &&
        (sharesOwned(state, target.id, owner) + certificate.shares) * 100 >
            stockRules.ownershipLimit(state, target.id, owner) * shareCount
    )
        return { reason: 'The exchange exceeds the ownership limit.' }
    const projected: StockState = stateWith(state, {
        ...copyFinances(state),
        ownershipLimitExemptions: structuredClone(state.ownershipLimitExemptions)
    })
    const presidency = applyPrivateShareExchange(
        projected,
        company.id,
        certificate.id,
        terms.ownershipLimit === 'exempt',
        stockRules
    )
    return {
        details: {
            privateCompanyId: request.privateCompanyId,
            certificateId: request.certificateId,
            companyId: target.id,
            shares: certificate.shares,
            exemptOwnershipLimit: terms.ownershipLimit === 'exempt',
            stockAction: terms.stockAction,
            ...(presidency ? { presidency } : {})
        }
    }
}

export function privateExchangeOffers(
    state: PrivateState,
    playerId: string,
    rules: PrivateRules,
    stockRules: StockRules
): PrivateExchangeRequest[] {
    return state.companies
        .filter((company) => company.kind === 'private' && !company.closed)
        .flatMap((company) =>
            (rules.exchangeTerms(state, company.id)?.certificateIds ?? []).map((certificateId) => ({
                playerId,
                privateCompanyId: company.id,
                certificateId
            }))
        )
        .filter((request) => evaluatePrivateExchange(state, request, rules, stockRules).details)
}

export function outOfTurnExchangeOffers(
    state: PrivateState,
    playerId: string,
    rules: PrivateRules,
    stockRules: StockRules
): PrivateExchangeRequest[] {
    if (state.activePlayerIds.includes(playerId)) return []
    return privateExchangeOffers(state, playerId, rules, stockRules).filter(
        (request) =>
            evaluatePrivateExchange(state, request, rules, stockRules).details?.stockAction ===
            'none'
    )
}

export function applyPrivateShareExchange(
    state: StockState,
    privateCompanyId: string,
    certificateId: string,
    exemptOwnershipLimit: boolean,
    rules: StockRules
): PresidencyChange | undefined {
    const surrendered = state.certificates.find(
        (item) => item.kind === 'private' && item.companyId === privateCompanyId
    )
    const received = state.certificates.find((item) => item.id === certificateId)
    assert(
        surrendered && received && received.kind === 'share',
        'Private exchange requires both certificates'
    )
    const { owner } = exchangeCertificate(state, surrendered.id, received.id)
    closePrivate(state, privateCompanyId)
    if (exemptOwnershipLimit)
        grantOwnershipLimitExemption(state, rules.charters, received.companyId, owner)
    if (!presidentOf(state, received.companyId)) return undefined
    const presidency = evaluatePresidency(
        state,
        received.companyId,
        rules.presidencyCandidates(state, received.companyId),
        undefined,
        presidencyExchangeTerms(rules)
    )
    assert(!presidency.reason, presidency.reason ?? 'Invalid exchange presidency')
    if (presidency.change) applyPresidencyChange(state, presidency.change)
    return presidency.change
}
