import {
    EighteenXXTransferTiming,
    controllingOwner,
    finiteCashOwnedBy,
    type EndingRules,
    type OperatingRules,
    type PhaseRules,
    type PrivateRules,
    type TrainFundingRules,
    type TransferRules
} from '@tabletop/18xx'
import { PrivateCatalog1880 } from './companies.js'
import { Investors1880 } from './investors.js'
import { ExchangingRocketState, requireState1880 } from './state.js'
import { Charters1880, MajorIds1880, PermitCompanies1880, allSharesOnSale } from './stock.js'
import { LastEightReason, TrainMarker1880 } from './trainRules.js'
import { Phases1880, RestoredTwoId } from './trains.js'

export { LastEightReason }

/** Foreign investors still in play, in number order (§VII). */
export function investorsInPlay(state: Parameters<OperatingRules['companyOrder']>[0]): string[] {
    return Investors1880.investorsInPlay(state)
}

/**
 * The privates pay, then the foreign investors operate, then the floated majors by their par,
 * top to bottom: highest price first, each price's slots in order (§IX).
 */
export function operatingOrder1880(state: Parameters<OperatingRules['companyOrder']>[0]): string[] {
    return PermitCompanies1880.operatingOrder(state, investorsInPlay(state))
}

export const OperatingRules1880: OperatingRules = {
    charters: Charters1880,
    // Operating rounds follow one another with no stock round between them; stock rounds
    // interrupt them when a kind of train runs out (§IX, §XII).
    roundCount: () => 'endless',
    companyOrder: operatingOrder1880
}

/**
 * Dividends go to the players' shares; shares in the bank and on a foreign investor pay nothing,
 * nor does the company receive their part. A foreign investor always withholds (§VII). Prices
 * move right on a payout and left otherwise, never under communism (§X, §XIII, §XIV).
 */
export const EarningsRules1880 = PermitCompanies1880.earningsRules

export const PhaseRules1880: PhaseRules = {
    rustTiming: (state, train) => Phases1880.rustTiming(state.phaseId, train.definitionId),
    discardOrder: (state, companyId) =>
        [...new Set([...(companyId ? [companyId] : []), ...operatingOrder1880(state)])].filter(
            (id) => MajorIds1880.includes(id)
        ),
    // Trains over the limit leave the game, unpaid for (§X).
    discardDestination: 'removed',
    // The first 4-train's phase waits for the Rocket's forced exchange (§VI).
    decisionState: (state) =>
        requireState1880(state).rocketExchanger ? ExchangingRocketState : undefined
}

export const PrivateRules1880: PrivateRules = {
    exchangeTerms: () => undefined,
    // From the first 4-train the privates pay nothing, their powers lasting (§XIV).
    phaseEffects: (state) => PrivateCatalog1880.closureEffects(state),
    operationEffects: () => [],
    description: (_state, id) => PrivateCatalog1880.definition(id).description ?? ''
}

/** Whether two companies have the same director. */
function sameDirector(
    state: Parameters<TransferRules['canPurchase']>[0],
    a: string,
    b: string
): boolean {
    const first = controllingOwner(state, a)
    const second = controllingOwner(state, b)
    return !!first && !!second && first.playerId === second.playerId
}

/**
 * From the first 3-train a company may buy a train from another of its director's companies, for
 * ¥1 or more from its treasury; never from another director's (§X Purchase of Trains).
 */
export const TransferRules1880: TransferRules = {
    ...EighteenXXTransferTiming,
    charters: Charters1880,
    canPurchase(state, companyId, asset) {
        if (asset.kind !== 'train' || !allSharesOnSale(state)) return false
        if (!EighteenXXTransferTiming.canPurchase(state, companyId, asset)) return false
        const train = state.trainInventory.trains.find((entry) => entry.id === asset.trainId)
        return (
            train?.status === 'owned' &&
            train.owner.kind === 'company' &&
            MajorIds1880.includes(train.owner.companyId) &&
            sameDirector(state, companyId, train.owner.companyId)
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
 * A company that must buy a train and cannot pay for it has its director make up the difference,
 * selling shares if they choose but changing no directorship; what is still short becomes the
 * director's debt (§X Forced Train Purchase). Nobody goes bankrupt. A forced purchase is the
 * cheapest new train, never a restored 2-train (R46).
 */
export const TrainFundingRules1880: TrainFundingRules = PermitCompanies1880.trainFundingRules(
    OperatingRules1880,
    RestoredTwoId
)

/**
 * Shares count at their current value; privates and company assets count for nothing; a foreign
 * investor still unmerged pays its owner a fifth of its treasury; debts are subtracted. After the
 * last 8-train, every company operates three more times, the train-marker company last (§VII,
 * §XV).
 */
export const EndingRules1880: EndingRules = {
    trigger: (state) => TrainMarker1880.endingTrigger(state),
    ...PermitCompanies1880.valuation
}
