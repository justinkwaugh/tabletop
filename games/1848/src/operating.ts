import * as Type from 'typebox'
import {
    EighteenXXTransferTiming,
    certificateWealthItem,
    controllingOwner,
    floatedCompaniesInMarketOrder,
    getCompany,
    loansOutstanding,
    marketDiscardOrder,
    marketShareValue,
    payOrWithholdEarningsRules,
    playerLoan,
    privateOwner,
    privatePowerUsed,
    sameOwner,
    type EndingRules,
    type EndingState,
    type GameEnding,
    type OperatingRules,
    type PhaseChanges,
    type PhaseRules,
    type PrivateEffect,
    type PrivateRules,
    type TransferRules
} from '@tabletop/18xx'
import { boeDividendPayments } from './boe.js'
import { comLaunched } from './com.js'
import {
    CommonwealthId1848,
    GhanPrivateId,
    NorthAustralianId,
    OodnadattaId,
    PrivateCatalog1848,
    TasmanianRailwaysId,
    TransAustralianId
} from './companies.js'
import { IpoPoolId1848, MarketPoolId1848, Names1848 } from './names.js'
import { TasmaniaPlacementState1848, requireState1848 } from './state.js'
import { Charters1848 } from './stock.js'
import { BoeEndLoans1848, EndSpaceId1848, Market1848 } from './stockMarket.js'
import { tasmaniaPlaced } from './tasmania.js'
import { Phases1848, TrainDepot1848, isGhanTrain } from './trains.js'

/** Trains and privates change hands between companies from the first 3-train (§4.1, §9.3). */
export const TradingPhaseId1848 = '3'
/** The first 5/5+ closes the privates (§4.1, §9.5). */
export const PrivateClosurePhaseId1848 = '5'

/** The floated companies by price, the COM only once it may operate (§5.3.2, §7.2). */
export function companyOrder1848(stateObject: object): string[] {
    const state = requireState1848(stateObject)
    return floatedCompaniesInMarketOrder(Market1848, state).filter(
        (companyId) => companyId !== CommonwealthId1848 || comLaunched(state)
    )
}

export const OperatingRules1848: OperatingRules = {
    charters: Charters1848,
    roundCount: (state) => Phases1848.phase(state.phaseId).operatingRounds,
    companyOrder: companyOrder1848,
    // The Bank of England pays after the privates, before any company operates (§7.2).
    roundStartPayments: (state) => boeDividendPayments(requireState1848(state))
}

// Unsold shares and the Bank Pool's pay nobody (§5.1.5); paying nothing moves left (digest §10.1).
export const EarningsRules1848 = payOrWithholdEarningsRules(Market1848, Charters1848, {
    unpaidPoolIds: [IpoPoolId1848, MarketPoolId1848],
    companyPoolIds: []
})

/** The player who places the Tasmania tile for its private: its owner, or its owner's director. */
export function tasmaniaPlacer(stateObject: object): string | undefined {
    const state = requireState1848(stateObject)
    if (getCompany(state, TasmanianRailwaysId).closed || tasmaniaPlaced(state)) return undefined
    const owner = privateOwner(state, TasmanianRailwaysId)
    if (owner?.kind === 'player') return owner.playerId
    if (owner?.kind === 'company') return controllingOwner(state, owner.companyId)?.playerId
    return undefined
}

/** The first 5/5+ obliges the Tasmania tile's holder to place it at once (§4.4). */
export const PhaseChanges1848: PhaseChanges = {
    schema: Type.Object(
        { tasmaniaPlacerId: Type.Optional(Type.String()) },
        { additionalProperties: false }
    ),
    apply(stateObject, event) {
        const state = requireState1848(stateObject)
        if (
            !Phases1848.isAtLeast(event.toPhaseId, PrivateClosurePhaseId1848) ||
            Phases1848.isAtLeast(event.fromPhaseId, PrivateClosurePhaseId1848)
        )
            return {}
        const placerId = tasmaniaPlacer(state)
        if (!placerId) return {}
        state.tasmaniaPlacerId = placerId
        return { tasmaniaPlacerId: placerId }
    }
}

export const PhaseRules1848: PhaseRules = {
    rustTiming: (state, train) => Phases1848.rustTiming(state.phaseId, train.definitionId),
    discardOrder: (state, companyId) => marketDiscardOrder(Market1848, state, companyId),
    // Trains over the limit leave the game (§8.1).
    discardDestination: 'removed',
    changes: PhaseChanges1848,
    decisionState: (state) =>
        requireState1848(state).tasmaniaPlacerId ? TasmaniaPlacementState1848 : undefined
}

/** The privates whose discount outlives them while unused (§4.3, §4.5). */
export const LastingPowerPrivateIds1848: readonly string[] = [OodnadattaId, GhanPrivateId]

/**
 * The first 5/5+ closes the privates; the Oodnadatta and the Ghan stay, earning nothing, while
 * their power is unused, and close as it is used (§4.1, §4.3, §4.5).
 */
function closureEffects(stateObject: object): PrivateEffect[] {
    const state = requireState1848(stateObject)
    return PrivateCatalog1848.closureEffects(state).flatMap((effect): PrivateEffect[] => {
        const { privateCompanyId } = effect
        if (
            effect.kind !== 'close' ||
            !LastingPowerPrivateIds1848.includes(privateCompanyId) ||
            privatePowerUsed(state, privateCompanyId)
        )
            return [effect]
        return getCompany(state, privateCompanyId).privateRevenue === 0
            ? []
            : [{ kind: 'income', privateCompanyId, revenue: 0 }]
    })
}

export const PrivateRules1848: PrivateRules = {
    exchangeTerms: () => undefined,
    phaseEffects: closureEffects,
    operationEffects: () => [],
    description: (_state, id) => PrivateCatalog1848.definition(id).description ?? ''
}

/** Whether a train may change hands between companies: from the first 3, never a 2E (§8.2.5). */
function tradeableTrain(state: object, trainId: string): boolean {
    const title = requireState1848(state)
    const train = title.trainInventory.trains.find((entry) => entry.id === trainId)
    return (
        Phases1848.isAtLeast(title.phaseId, TradingPhaseId1848) &&
        !!train &&
        !isGhanTrain(train.definitionId)
    )
}

/** Privates the companies may buy: none of the P5 and P6 (§4.6, §4.7). */
const UnsaleablePrivateIds: readonly string[] = [TransAustralianId, NorthAustralianId]

export const TransferRules1848: TransferRules = {
    ...EighteenXXTransferTiming,
    charters: Charters1848,
    canPurchase(state, companyId, asset) {
        if (asset.kind === 'train')
            return (
                tradeableTrain(state, asset.trainId) &&
                EighteenXXTransferTiming.canPurchase(state, companyId, asset)
            )
        return EighteenXXTransferTiming.canPurchase(state, companyId, asset)
    },
    // Companies of one director trade trains for £1 or more, others at face value (§8.3.4);
    // a company buys P1–P4 from its own director in phases 3 and 4 within its range (§4.1).
    priceRange(state, companyId, asset) {
        if (asset.kind === 'train') {
            if (!tradeableTrain(state, asset.trainId)) return undefined
            const train = state.trainInventory.trains.find((entry) => entry.id === asset.trainId)
            if (train?.status !== 'owned') return undefined
            const buyer = controllingOwner(state, companyId)
            const seller =
                train.owner.kind === 'company'
                    ? controllingOwner(state, train.owner.companyId)
                    : undefined
            if (buyer && seller && sameOwner(buyer, seller)) return { minimum: 1 }
            const price = TrainDepot1848.trainDefinition(train.definitionId).price
            return { minimum: price, maximum: price }
        }
        if (asset.kind !== 'private') return undefined
        const { privateCompanyId } = asset
        const owner = privateOwner(state, privateCompanyId)
        const director = controllingOwner(state, companyId)
        if (
            UnsaleablePrivateIds.includes(privateCompanyId) ||
            !Phases1848.isAtLeast(state.phaseId, TradingPhaseId1848) ||
            Phases1848.isAtLeast(state.phaseId, PrivateClosurePhaseId1848) ||
            owner?.kind !== 'player' ||
            !director ||
            !sameOwner(owner, director)
        )
            return undefined
        return PrivateCatalog1848.priceRange(privateCompanyId)
    },
    afterPurchase: () => {}
}

export const BankBrokenReason1848 = 'Bank broken'
export const MarketTopReason1848 = 'A share price reached £450'
export const LoansReason1848 = 'The Bank of England lent its 16th loan'
export const ReceivershipsReason1848 = 'A fifth company went into receivership'
/** The fifth receivership ends the game (§13.1). */
export const ReceivershipsToEnd1848 = 5

/** The current set of operating rounds, or the next full one if none is under way (§13.1). */
function endingAfterSet(state: EndingState, reason: string): GameEnding {
    const set = state.operatingSet
    return {
        reason,
        finalOperatingSet: (set?.number ?? 0) + (!set || set.completed ? 1 : 0)
    }
}

export const EndingRules1848: EndingRules = {
    trigger(state) {
        const title = requireState1848(state)
        if (state.bank.broken) return endingAfterSet(state, BankBrokenReason1848)
        if (state.stockMarket.stacks.some((stack) => stack.spaceId === EndSpaceId1848))
            return endingAfterSet(state, MarketTopReason1848)
        if (loansOutstanding(title) >= BoeEndLoans1848)
            return endingAfterSet(state, LoansReason1848)
        if (title.receiverships.length >= ReceivershipsToEnd1848)
            return endingAfterSet(state, ReceivershipsReason1848)
        return undefined
    },
    // Shares count at their price, the BoE's at its own; privates and treasuries count for
    // nothing (§13.2).
    certificateItems(state, certificate) {
        const value =
            certificate.kind === 'share' ? marketShareValue(Market1848, state, certificate) : 0
        return [certificateWealthItem(Names1848, certificate, value)]
    },
    // What a player still owes the bank comes off their wealth (open question 5).
    playerItems(state, playerId) {
        const owed = playerLoan(requireState1848(state), playerId)
        return owed
            ? [{ assetId: `debt:${playerId}`, label: 'Debt to the bank', value: -owed }]
            : []
    }
}
