import {
    EighteenXXTransferTiming,
    finiteCashOwnedBy,
    getCompany,
    type EndingRules,
    type OperatingRules,
    type PhaseRules,
    type PrivateRules,
    type TrainFundingRules,
    type TransferRules
} from '@tabletop/18xx'
import { PrivateCatalogRomania } from './companies.js'
import { InvestorsRomania } from './investors.js'
import { PhaseChangesRomania, PhaseDecisionRomania } from './privatePowers.js'
import { ChartersRomania, MajorIdsRomania, PermitCompaniesRomania } from './stock.js'
import { TrainMarkerRomania } from './trainRules.js'
import { PhasesRomania, RestoredTwoId, TenderId } from './trains.js'

/**
 * The privates pay, then the foreign investors operate in number order, then the share companies
 * down the round track: highest par first, each par's rows in order (§VII.1).
 */
export function operatingOrderRomania(
    state: Parameters<OperatingRules['companyOrder']>[0]
): string[] {
    return PermitCompaniesRomania.operatingOrder(state, InvestorsRomania.investorsInPlay(state))
}

export const OperatingRulesRomania: OperatingRules = {
    charters: ChartersRomania,
    // The round track runs round and round; stock rounds interrupt it when the last train of a
    // kind is bought or exported (§VII.1).
    roundCount: () => 'endless',
    companyOrder: operatingOrderRomania
}

export const EarningsRulesRomania = PermitCompaniesRomania.earningsRules

export const PhaseRulesRomania: PhaseRules = {
    rustTiming: (state, train) => PhasesRomania.rustTiming(state.phaseId, train.definitionId),
    discardOrder: (state, companyId) =>
        [...new Set([...(companyId ? [companyId] : []), ...operatingOrderRomania(state)])].filter(
            (id) => MajorIdsRomania.includes(id)
        ),
    // Trains over the limit go to the train pool unpaid, where companies may buy them at face
    // value; the limit first falls at B2, so the pool opens in phase B as the rules say (§VII.3.8).
    discardDestination: 'market',
    changes: PhaseChangesRomania,
    ...PhaseDecisionRomania
}

export const PrivateRulesRomania: PrivateRules = {
    exchangeTerms: () => undefined,
    // From phase B2 the privates pay nothing, their powers lasting (§II.3.1).
    phaseEffects: (state) => PrivateCatalogRomania.closureEffects(state),
    operationEffects: () => [],
    description: (_state, id) => PrivateCatalogRomania.definition(id).description ?? ''
}

/**
 * From phase B a company may buy a train from another company, its director agreeing, for a price
 * of at least Ł1 announced to all; never the tender (§VII.3.8).
 */
export const TransferRulesRomania: TransferRules = {
    ...EighteenXXTransferTiming,
    charters: ChartersRomania,
    canPurchase(state, companyId, asset) {
        if (asset.kind !== 'train' || !PermitCompaniesRomania.allSharesOnSale(state)) return false
        if (!EighteenXXTransferTiming.canPurchase(state, companyId, asset)) return false
        const train = state.trainInventory.trains.find((entry) => entry.id === asset.trainId)
        return (
            train?.status === 'owned' &&
            train.definitionId !== TenderId &&
            train.owner.kind === 'company' &&
            train.owner.companyId !== companyId &&
            MajorIdsRomania.includes(train.owner.companyId) &&
            !getCompany(state, train.owner.companyId).closed
        )
    },
    priceRange(state, companyId, asset) {
        if (asset.kind !== 'train') return undefined
        return {
            minimum: 1,
            maximum: finiteCashOwnedBy(state, { kind: 'company', companyId })
        }
    },
    afterPurchase: () => {}
}

/**
 * Emergency funding (§VII.3.9): the director makes up a forced purchase of the cheapest train,
 * never a restored 2-train, selling shares if they choose but changing no directorship; what is
 * still short is a loan with 50% interest at once and again each stock round's end.
 */
export const TrainFundingRulesRomania: TrainFundingRules = PermitCompaniesRomania.trainFundingRules(
    OperatingRulesRomania,
    RestoredTwoId
)

/**
 * Cash and shares at their market value, less debts; privates and company assets count for
 * nothing; an investor still in play pays its owner a fifth of its treasury (§IX.2).
 */
export const EndingRulesRomania: EndingRules = {
    trigger: (state) => TrainMarkerRomania.endingTrigger(state),
    ...PermitCompaniesRomania.valuation
}
