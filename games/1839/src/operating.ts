import {
    EighteenXXTransferTiming,
    certificateWealthItem,
    controllingOwner,
    currentPrivateRevenue,
    getCompany,
    marketDiscardOrder,
    marketShareValue,
    ownsNoTrain,
    privateOwner,
    solventPlayerCount,
    settleCashPayments,
    trainsOwnedBy,
    type EndingRules,
    type OperatingRules,
    type PhaseChanges,
    type PhaseRules,
    type PrivateRules,
    type TransferRules
} from '@tabletop/18xx'
import * as Type from 'typebox'
import {
    ConvertingPrivateIds,
    GreenPrivateIds,
    PrivateCatalog1839,
    PrivateMajorShares1839,
    privateMajorId1839,
    PublicCompanyIds1839
} from './companies.js'
import { recordConversions } from './conversions.js'
import {
    CreditMobilierId,
    DiepenbrockId,
    HandelsvereenigingId,
    KoninklijkeFabriekId
} from './ids.js'
import { Names1839 } from './names.js'
import { companyOrder1839 } from './order.js'
import { turnConsequencesAwait } from './pending.js'
import { requireState1839, type HydratedState1839 } from './state.js'
import { Charters1839, priceReachedEnd } from './stock.js'
import { Market1839 } from './stockMarket.js'
import { OpenBarriersVariantId1839 } from './tiles.js'
import {
    DiepenbrockTrain1839,
    LocalTrainId1839,
    Phases1839,
    isRTrain,
    phaseAtLeast
} from './trains.js'

const Id = Type.String({ minLength: 1 })

/** The Koninklijke Fabriek's growth each round, and its cap without a directorship (§14.2.3.2.4). */
const FabriekGrowth = 20
const FabriekCap = 40

function directsCompany(state: HydratedState1839, playerId: string): boolean {
    return PublicCompanyIds1839.some(
        (companyId) =>
            getCompany(state, companyId).started &&
            controllingOwner(state, companyId)?.playerId === playerId
    )
}

/** What the Koninklijke Fabriek pays as the round starts (§14.2.3.2.4). */
export function fabriekRevenue(state: HydratedState1839): number {
    const revenue = getCompany(state, KoninklijkeFabriekId).privateRevenue ?? 0
    const owner = privateOwner(state, KoninklijkeFabriekId)
    return owner?.kind === 'player' && !directsCompany(state, owner.playerId)
        ? Math.min(revenue, FabriekCap)
        : revenue
}

/** Raises what the Koninklijke Fabriek pays next, once it has paid. */
export function growFabriek(state: HydratedState1839, paid: number): void {
    const company = state.companies.find(({ id }) => id === KoninklijkeFabriekId)
    if (company && !company.closed) company.privateRevenue = paid + FabriekGrowth
}

export const OperatingRules1839: OperatingRules = {
    charters: Charters1839,
    roundCount: (state) => Phases1839.phase(state.phaseId).operatingRounds,
    companyOrder: companyOrder1839,
    privateIncome: (state, privateId) =>
        privateId === KoninklijkeFabriekId
            ? fabriekRevenue(requireState1839(state))
            : currentPrivateRevenue(state, Charters1839, privateId)
}

/** Crédit Mobilier's credit as it closes (§14.2.3.2.3). */
const CreditMobilierCash = 800

const CreditPayment = Type.Object(
    { playerId: Id, amount: Type.Integer({ minimum: 1 }) },
    { additionalProperties: false }
)

/** Pays Crédit Mobilier's owner and hands them the Handelsvereeniging (§14.2.3.2.3). */
function convertCreditMobilier(state: HydratedState1839) {
    const owner = openPrivateOwner(state, CreditMobilierId)
    if (!owner) return {}
    const credit = { playerId: owner, amount: CreditMobilierCash }
    settleCashPayments(state, [
        { from: { kind: 'bank' }, to: { kind: 'player', playerId: owner }, amount: credit.amount }
    ])
    const charge = state.certificates.find(({ companyId }) => companyId === HandelsvereenigingId)
    if (charge) charge.owner = { kind: 'player', playerId: owner }
    return { credit }
}

/** Hands Diepenbrock's owner the R4 train it becomes (§14.2.3.2.2). */
function convertDiepenbrock(state: HydratedState1839) {
    const owner = openPrivateOwner(state, DiepenbrockId)
    if (!owner) return {}
    state.trainInventory.trains.push({
        ...DiepenbrockTrain1839,
        status: 'owned',
        owner: { kind: 'player', playerId: owner }
    })
    state.diepenbrockOwnerId = owner
    return { trainOwnerId: owner }
}

function openPrivateOwner(state: HydratedState1839, privateId: string): string | undefined {
    const company = state.companies.find(({ id }) => id === privateId)
    if (!company || company.closed) return undefined
    const owner = privateOwner(state, privateId)
    return owner?.kind === 'player' ? owner.playerId : undefined
}

/** The yellow and brown privates this phase closes (§14.2.3). */
function closingPrivateIds(state: HydratedState1839): string[] {
    return PrivateCatalog1839.closureEffects(state).flatMap((effect) =>
        effect.kind === 'close' && ConvertingPrivateIds.includes(effect.privateCompanyId)
            ? [effect.privateCompanyId]
            : []
    )
}

const PhaseChanges1839 = {
    schema: Type.Object(
        {
            conversions: Type.Array(
                Type.Object({ privateId: Id, playerId: Id }, { additionalProperties: false })
            ),
            credit: Type.Optional(CreditPayment),
            trainOwnerId: Type.Optional(Id),
            barriersOpened: Type.Optional(Type.Literal(true))
        },
        { additionalProperties: false }
    ),
    apply(stateObject, event) {
        const state = requireState1839(stateObject)
        const begins = (phaseId: Parameters<typeof phaseAtLeast>[1]) =>
            phaseAtLeast(state, phaseId) && !phaseAtLeast({ phaseId: event.fromPhaseId }, phaseId)
        if (phaseAtLeast(state, 'dark-green')) state.nationalizationDue = true
        if (begins('purple')) state.purpleSet = state.operatingSet?.number ?? 1
        const opens = begins('light-red')
        if (opens) state.tileInventory.variantId = OpenBarriersVariantId1839
        return {
            conversions: recordConversions(state, closingPrivateIds(state)),
            ...(begins('dark-brown')
                ? { ...convertCreditMobilier(state), ...convertDiepenbrock(state) }
                : {}),
            ...(opens ? { barriersOpened: true as const } : {})
        }
    }
} satisfies PhaseChanges

export type PhaseChanges1839 = Type.Static<typeof PhaseChanges1839.schema>

export const PhaseRules1839: PhaseRules = {
    // An R train that has not run stays until it has (§16.3.2.5).
    rustTiming(state, train) {
        const timing = Phases1839.rustTiming(state.phaseId, train.definitionId)
        if (!timing || train.status !== 'owned' || !isRTrain(train.definitionId)) return timing
        return requireState1839(state).ranTrainIds.includes(train.id) ? timing : 'after-operation'
    },
    discardOrder: (state, companyId) => marketDiscardOrder(Market1839, state, companyId),
    discardDestination: 'removed',
    changes: PhaseChanges1839
}

export const PrivateRules1839: PrivateRules = {
    exchangeTerms: () => undefined,
    phaseEffects: (state) => PrivateCatalog1839.closureEffects(state),
    operationEffects: () => [],
    description(state, id) {
        const rules = PrivateCatalog1839.definition(id).description ?? ''
        const companyId = privateMajorId1839(requireState1839(state), id)
        const shares =
            companyId &&
            `**Comes with ${PrivateMajorShares1839[id].percent}% of ${Names1839.company(companyId)}.**`
        return [shares, rules].filter(Boolean).join('\n\n')
    },
    blocking: (state, id) => PrivateCatalog1839.blocking(state, id)
}

/** The first of a 2× certificate's trains, which stands for both in a sale (§16.3.2.1). */
function certificateTrainIds(
    state: Parameters<TransferRules['canPurchase']>[0],
    trainId: string
): string[] {
    const train = state.trainInventory.trains.find(({ id }) => id === trainId)
    if (train?.status !== 'owned' || train.definitionId !== LocalTrainId1839) return [trainId]
    return trainsOwnedBy(state, train.owner)
        .filter(({ definitionId }) => definitionId === LocalTrainId1839)
        .map(({ id }) => id)
}

export const TransferRules1839: TransferRules = {
    ...EighteenXXTransferTiming,
    charters: Charters1839,
    tradesObsoleteTrains: true,
    // A company buys another's trains once it owns one (§8.3.5), and green privates from light
    // green at any time in its turn (§8.3).
    canPurchase(state, companyId, asset) {
        if (!EighteenXXTransferTiming.canPurchase(state, companyId, asset)) return false
        if (asset.kind === 'private')
            return (
                GreenPrivateIds.includes(asset.privateCompanyId) &&
                phaseAtLeast(state, 'light-green')
            )
        return (
            asset.kind === 'train' &&
            !ownsNoTrain(state, companyId) &&
            certificateTrainIds(state, asset.trainId)[0] === asset.trainId
        )
    },
    priceRange(state, _companyId, asset) {
        if (asset.kind === 'train') return { minimum: 1 }
        if (asset.kind !== 'private') return undefined
        return privateOwner(state, asset.privateCompanyId)?.kind === 'player'
            ? PrivateCatalog1839.priceRange(asset.privateCompanyId)
            : undefined
    },
    // Both trains of a 2× certificate change hands.
    afterPurchase(state, offer) {
        const { asset, buyer } = offer
        if (asset.kind !== 'train' || offer.seller.kind !== 'company') return
        const bought = state.trainInventory.trains.find(({ id }) => id === asset.trainId)
        if (bought?.definitionId !== LocalTrainId1839) return
        const rest = trainsOwnedBy(state, offer.seller)
            .filter(({ definitionId }) => definitionId === LocalTrainId1839)
            .map(({ id }) => id)
        state.trainInventory.trains = state.trainInventory.trains.map((train) =>
            rest.includes(train.id) && train.status === 'owned'
                ? { ...train, owner: { ...buyer } }
                : train
        )
    }
}

export const PriceReason1839 = 'A share price reached ƒ300'
export const PurpleReason1839 = 'Purple phase'
export const LastPlayerReason1839 = 'One player remains'

/**
 * One player left, or a ƒ300 price in a stock round, ends the game at once; a ƒ300 price in an
 * operating round at its end; purple after its first full set of operating rounds (§10.1).
 */
export const EndingRules1839: EndingRules = {
    trigger(state) {
        const set = state.operatingSet
        if (solventPlayerCount(state) === 1) return { reason: LastPlayerReason1839 }
        if (priceReachedEnd(state))
            return !set || set.completed
                ? { reason: PriceReason1839 }
                : {
                      reason: PriceReason1839,
                      finalOperatingSet: set.number,
                      finalOperatingRound: set.roundNumber
                  }
        const { purpleSet } = requireState1839(state)
        return purpleSet
            ? { reason: PurpleReason1839, finalOperatingSet: purpleSet + 1 }
            : undefined
    },
    roundPending: (state) => turnConsequencesAwait(requireState1839(state)),
    certificateItems(state, certificate) {
        const value =
            certificate.kind === 'private'
                ? PrivateCatalog1839.faceValue(certificate.companyId)
                : marketShareValue(Market1839, state, certificate)
        return [certificateWealthItem(Names1839, certificate, value)]
    }
}
