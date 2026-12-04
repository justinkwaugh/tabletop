import {
    openShares,
    presidentOf,
    privateOwner,
    sameOwner,
    type OpenShare,
    sharesOwned,
    type Owner
} from '../finance/finance.js'
import type { PrivateExchangeTerms, PrivateRules, PrivateState } from '../privates/privateRules.js'
import { companyShareCount } from '../company/companyCharters.js'
import { exceedsStockLimits, type StockRules } from './stockRules.js'
import type { StockState } from './stockState.js'
import {
    buyGoalMet,
    withIgnoredStops,
    type IgnorableStockInstructionStop,
    type StandingStockInstruction,
    type StockInstruction,
    type StockInstructionStopReason,
    type StockPositionSnapshot
} from './stockInstruction.js'

export function createStandingStockInstruction(
    state: StockState,
    playerId: string,
    instruction: StockInstruction,
    rules: StockRules
): StandingStockInstruction {
    const titleSnapshot = rules.instructions?.titleSnapshot?.(state, playerId)
    return {
        playerId,
        instruction: withIgnoredStops(instruction, instruction.ignoredStops ?? []),
        snapshot: stockPositionSnapshot(state, playerId, rules),
        ...(titleSnapshot ? { titleSnapshot } : {})
    }
}

export function stockPositionSnapshot(
    state: StockState,
    playerId: string,
    rules: Pick<StockRules, 'charters'>
): StockPositionSnapshot {
    const owner: Owner = { kind: 'player', playerId }
    return state.companies.flatMap((company) => {
        if (!companyShareCount(state, rules.charters, company.id)) return []
        const rivalShares = Math.max(
            0,
            ...state.players
                .filter((player) => player.playerId !== playerId)
                .map((player) =>
                    sharesOwned(state, company.id, { kind: 'player', playerId: player.playerId })
                )
        )
        const president = presidentOf(state, company.id)
        return [
            {
                companyId: company.id,
                started: company.started === true,
                ...(president ? { president } : {}),
                ownerShares: sharesOwned(state, company.id, owner),
                rivalShares,
                bankShares: sharesOwned(state, company.id, { kind: 'bank' })
            }
        ]
    })
}

type ExchangeRules = Pick<PrivateRules, 'exchangeTerms'>

export function stockPositionChange(
    state: PrivateState,
    standing: StandingStockInstruction,
    rules: StockRules,
    privateRules: ExchangeRules
): StockInstructionStopReason | undefined {
    const familyChange = () => familyPositionChange(state, standing, rules, privateRules)
    return rules.instructions?.positionChange
        ? rules.instructions.positionChange(state, standing, familyChange)
        : familyChange()
}

function familyPositionChange(
    state: PrivateState,
    standing: StandingStockInstruction,
    rules: StockRules,
    privateRules: ExchangeRules
): StockInstructionStopReason | undefined {
    const owner: Owner = { kind: 'player', playerId: standing.playerId }
    const watches = (stop: IgnorableStockInstructionStop) =>
        !standing.instruction.ignoredStops?.includes(stop)
    if (exceedsStockLimits(state, owner, rules)) return { code: 'limits' }
    const { instruction } = standing
    // Buying keeps the target's presidency ahead of a rival buying alongside, until the goal is met.
    const stillBuyingCompanyId =
        instruction.kind === 'buy' && !buyGoalMet(state, instruction, standing.playerId)
            ? instruction.companyId
            : undefined
    for (const current of stockPositionSnapshot(state, standing.playerId, rules)) {
        const before = standing.snapshot.find((item) => item.companyId === current.companyId)
        if (!before) continue
        const companyId = current.companyId
        if (watches('company-started') && !before.started && current.started)
            return { code: 'company-started', companyId }
        const presidentChanged =
            (before.president === undefined) !== (current.president === undefined) ||
            (before.president &&
                current.president &&
                !sameOwner(before.president, current.president))
        if (
            watches('president-changed') &&
            presidentChanged &&
            !(current.president && sameOwner(current.president, owner))
        )
            return { code: 'president-changed', companyId }
        if (watches('shares-sold') && current.bankShares > before.bankShares)
            return { code: 'shares-sold', companyId }
        const presides = current.president !== undefined && sameOwner(current.president, owner)
        // A rival can only tie a president holding half, and a tie keeps the president.
        const secure =
            rules.instructions?.securePresidency?.(state, current.companyId, owner) ??
            current.ownerShares * 2 >=
                (companyShareCount(state, rules.charters, current.companyId) ?? 0)
        if (
            watches('presidency-threatened') &&
            companyId !== stillBuyingCompanyId &&
            presides &&
            !secure &&
            current.rivalShares > before.rivalShares &&
            rivalCouldPass(state, companyId, owner, rules, privateRules)
        )
            return { code: 'presidency-threatened', companyId }
    }
    return undefined
}

/** Whether a rival could hold more of the company than the owner after their next stock turn. */
function rivalCouldPass(
    state: PrivateState,
    companyId: string,
    owner: Owner,
    rules: StockRules,
    privateRules: ExchangeRules
): boolean {
    const ownerShares = sharesOwned(state, companyId, owner)
    return state.players.some(({ playerId }) => {
        const rival: Owner = { kind: 'player', playerId }
        return (
            !sameOwner(rival, owner) &&
            sharesOwned(state, companyId, rival) +
                oneTurnGain(state, companyId, rival, rules, privateRules) >
                ownerShares
        )
    })
}

/** The most shares of the company a rival could gain in one stock turn. */
function oneTurnGain(
    state: PrivateState,
    companyId: string,
    rival: Owner,
    rules: StockRules,
    privateRules: ExchangeRules
): number {
    const certificates = openShares(state, companyId).filter(
        (certificate) => !certificate.president
    )
    if (furtherPurchasesPossible(state, certificates, rival, rules)) return Number.POSITIVE_INFINITY
    const purchase = Math.max(0, ...certificates.map((certificate) => certificate.shares))
    const exchanges = privateExchanges(state, companyId, rival, privateRules)
    const instead = exchanges.filter((exchange) => exchange.stockAction === 'purchase')
    const alongside = exchanges.filter((exchange) => exchange.stockAction !== 'purchase')
    return (
        Math.max(purchase, ...instead.map((exchange) => exchange.shares)) +
        alongside.reduce((sum, exchange) => sum + exchange.shares, 0)
    )
}

// Every pool is asked, since another player's sale may fill one before the rival's turn.
function furtherPurchasesPossible(
    state: PrivateState,
    certificates: readonly OpenShare[],
    rival: Owner,
    rules: StockRules
): boolean {
    const { multipleBuys } = rules
    return (
        !!multipleBuys &&
        certificates.some((certificate) =>
            state.certificatePools.some((pool) =>
                multipleBuys.allowsAnother(
                    state,
                    { ...certificate, poolId: pool.id },
                    [{ kind: 'share', companyId: certificate.companyId, poolId: pool.id }],
                    rival
                )
            )
        )
    )
}

/** The privates a rival holds that exchange for a share of the company, with its size. */
function privateExchanges(
    state: PrivateState,
    companyId: string,
    rival: Owner,
    privateRules: ExchangeRules
): { stockAction: PrivateExchangeTerms['stockAction']; shares: number }[] {
    return state.companies.flatMap((company) => {
        if (company.kind !== 'private') return []
        const holder = privateOwner(state, company.id)
        if (!holder || !sameOwner(holder, rival)) return []
        const terms = privateRules.exchangeTerms(state, company.id)
        const shares = openShares(state, companyId)
            .filter((certificate) => terms?.certificateIds.includes(certificate.id))
            .map((certificate) => certificate.shares)
        return terms && shares.length
            ? [{ stockAction: terms.stockAction, shares: Math.max(...shares) }]
            : []
    })
}
