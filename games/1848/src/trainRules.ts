import {
    TrainPurchase,
    automaticBorrowing,
    closePrivate,
    controllingOwner,
    getCompany,
    privateOwner,
    privatePowerUsed,
    purchaseChoices,
    recordPrivatePowerUse,
    requiresStationRoute,
    sameOwner,
    trainsOwnedBy,
    type TrainPurchaseDetails,
    type TrainRules
} from '@tabletop/18xx'
import { CentralAustralianId1848, GhanPrivateId, NorthAustralianId } from './companies.js'
import { CompulsoryLoanRules1848 } from './loans.js'
import { Map1848 } from './map.js'
import { PrivateClosurePhaseId1848, TransferRules1848 } from './operating.js'
import { requireState1848, type HydratedState1848 } from './state.js'
import { Market1848, receivershipSpaceId1848 } from './stockMarket.js'
import { TileSet1848 } from './tiles.js'
import {
    DieselId1848,
    DiscountedGhanTrainId1848,
    GhanTrainId1848,
    Phases1848,
    TrainDepot1848,
    isGhanTrain
} from './trains.js'

/** The 2E Ghan goes on sale with the first 5/5+ (§8.2.5, §9.5). */
const GhanPhaseId = '5'
/** A 4/4+ traded for a D takes £300 off it (§8.2.4). */
const DieselTradeIns: readonly string[] = ['4', '4+']
const DieselCredit = 300

const hasRoute = requiresStationRoute(Map1848, TileSet1848)

/** Whether the company may buy its 2E with the Ghan private's discount (§4.5). */
function ghanDiscountFor(state: object, companyId: string): boolean {
    const title = requireState1848(state)
    if (privatePowerUsed(title, GhanPrivateId) || getCompany(title, GhanPrivateId).closed)
        return false
    const owner = privateOwner(title, GhanPrivateId)
    const director = controllingOwner(title, companyId)
    return (
        !!owner &&
        ((owner.kind === 'company' && owner.companyId === companyId) ||
            (owner.kind === 'player' && owner.playerId === director?.playerId))
    )
}

/** Whether the company owns a train other than a 2E, as it must (§8.1). */
function ownsRequiredTrain(state: HydratedState1848, companyId: string): boolean {
    return trainsOwnedBy(state, { kind: 'company', companyId }).some(
        (train) => !isGhanTrain(train.definitionId)
    )
}

/** The trains' rules before the compulsory purchase's borrowing, which judges by them. */
const TrainRules1848Base: TrainRules = {
    depot: TrainDepot1848,
    // A company with a route must own a train; its 2E does not count (§5.1.7, §8.2.5).
    requiresTrain: (state, companyId) =>
        !ownsRequiredTrain(requireState1848(state), companyId) && hasRoute(state, companyId),
    // A 4/4+ traded in takes £300 off a D (§8.2.4).
    exchangePrice: (_state, _companyId, definitionId, train) =>
        definitionId === DieselId1848 && DieselTradeIns.includes(train.definitionId)
            ? TrainDepot1848.trainDefinition(DieselId1848).price - DieselCredit
            : undefined,
    // The next train in either of its versions, and from the first 5/5+ the 2E (§8.3.2, §8.3.3).
    availableDefinitions(state) {
        const next = TrainDepot1848.nextDefinitionId(state.trainInventory)
        const companyId = state.trainPurchaseStep?.companyId
        const ghan = Phases1848.isAtLeast(state.phaseId, GhanPhaseId)
            ? [
                  GhanTrainId1848,
                  ...(companyId && ghanDiscountFor(state, companyId)
                      ? [DiscountedGhanTrainId1848]
                      : [])
              ]
            : []
        return [...(next ? TrainDepot1848.certificateDefinitions(next) : []), ...ghan]
    },
    phaseAfterPurchase: (state, definitionId) =>
        Phases1848.phaseAfterPurchase(state.phaseId, definitionId),
    trainLimit: (state) => Phases1848.phase(state.phaseId).trainLimit,
    // The 2E counts for no limit, so a company at its limit may still buy one (§8.2.5).
    limitExemption: (_state, _companyId, definitionId) => isGhanTrain(definitionId),
    countsForLimit: (_state, train) => !isGhanTrain(train.definitionId),
    satisfiesRequirement: (_state, train) => !isGhanTrain(train.definitionId),
    limitReason: (state, companyId, definitionId) =>
        isGhanTrain(definitionId) &&
        trainsOwnedBy(state, { kind: 'company', companyId }).some((train) =>
            isGhanTrain(train.definitionId)
        )
            ? 'A company may own only one 2E.'
            : undefined,
    purchaseLimit: () => 'unlimited',
    // The North Australian closes when the CAR buys a train (§4.7).
    privatesClosedByPurchase: (state, companyId) =>
        companyId === CentralAustralianId1848 && !getCompany(state, NorthAustralianId).closed
            ? [NorthAustralianId]
            : [],
    // The Ghan's discount is used once; it closes as it is used after the privates close (§4.5).
    afterTrainsDepart(state, departures) {
        const title = requireState1848(state)
        if (
            departures.some(
                (departure) =>
                    departure.cause === 'purchase' &&
                    departure.definitionId === DiscountedGhanTrainId1848
            )
        ) {
            recordPrivatePowerUse(title, GhanPrivateId)
            if (Phases1848.isAtLeast(title.phaseId, PrivateClosurePhaseId1848))
                closePrivate(title, GhanPrivateId)
        }
        return []
    }
}

/**
 * Whether the operating company that must buy a train cannot pay for one from its own treasury:
 * at the bank, in the open market, or from another company of its director's, which it may buy
 * for £1 (§8.3.7, Helmut 2009). Another director's train is not counted, as its sale needs that
 * director's agreement.
 */
export function compulsoryPurchase(stateObject: object): boolean {
    const state = requireState1848(stateObject)
    const companyId = state.trainPurchaseStep?.companyId
    if (!companyId || state.machineState !== 'BuyingTrains') return false
    if (!TrainRules1848Base.requiresTrain(state, companyId)) return false
    const purchase = new TrainPurchase(state, TrainRules1848Base)
    const affordable = (details: TrainPurchaseDetails | undefined) =>
        !!details && !isGhanTrain(details.definitionId)
    if (purchase.offers().some((offer) => affordable(offer.evaluation.details))) return false
    if (purchase.marketOffers().some((offer) => affordable(offer.details))) return false
    const director = controllingOwner(state, companyId)
    return (
        !director ||
        !purchaseChoices(state, director.playerId, TransferRules1848, TrainRules1848Base).some(
            ({ request }) => {
                if (request.asset.kind !== 'train' || request.seller.kind !== 'company')
                    return false
                const seller = controllingOwner(state, request.seller.companyId)
                const { trainId } = request.asset
                const train = state.trainInventory.trains.find((entry) => entry.id === trainId)
                return (
                    !!train &&
                    !isGhanTrain(train.definitionId) &&
                    !!seller &&
                    sameOwner(seller, director)
                )
            }
        )
    )
}

/**
 * Loans for a train the company must buy from the bank and cannot otherwise afford: its director
 * chooses any train the bank sells and pays nothing, and it borrows until it can pay; at the
 * receivership column, or with no loans left, the train is not bought and the company enters
 * receivership (§8.4).
 */
const CompulsoryBorrowing1848 = automaticBorrowing(CompulsoryLoanRules1848)

export const TrainRules1848: TrainRules = {
    ...TrainRules1848Base,
    borrowing: {
        loans: CompulsoryBorrowing1848,
        allowed: (state, request) =>
            !isGhanTrain(request.definitionId) &&
            TrainDepot1848.nextTrain(state.trainInventory, request.definitionId)?.id ===
                request.trainId &&
            compulsoryPurchase(state),
        // No loan left sends the company straight into receivership (§8.4.4).
        fallsShort(stateObject, companyId) {
            const state = requireState1848(stateObject)
            const space = Market1848.companySpace(state.stockMarket, companyId)
            if (space.price > 0)
                Market1848.placeMarker(
                    state.stockMarket,
                    companyId,
                    receivershipSpaceId1848(space.row)
                )
        }
    }
}
