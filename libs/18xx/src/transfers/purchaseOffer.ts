import * as Type from 'typebox'
import { assert, assertExists } from '@tabletop/common'
import {
    totalCertificateShares,
    Owner,
    cashOwnedBy,
    finiteCashOwnedBy,
    controllingOwner,
    privateOwner,
    sameOwner
} from '../finance/finance.js'
import { CashPayment, settleCashPayments } from '../finance/cashPayments.js'
import { trainCanBeTraded } from '../trains/train.js'
import { trainsCountingForLimit, type TrainRules } from '../trains/trainPurchase.js'
import { closePrivatesOnTrainPurchase } from '../trains/buyTrain.js'
import type { CompanyDecisionState } from '../privates/companyDecision.js'
import { settleTrainDepartures } from '../trains/trainDepartures.js'
import { AssetTransfer, StationTransfer } from '../company/companyMerger.js'
import { companyShareCount, type CompanyCharters } from '../company/companyCharters.js'

const Id = Type.String({ minLength: 1 })
export const OrdinaryPurchaseAsset = Type.Union([
    Type.Object({ kind: Type.Literal('train'), trainId: Id }, { additionalProperties: false }),
    Type.Object(
        { kind: Type.Literal('private'), privateCompanyId: Id },
        { additionalProperties: false }
    ),
    /** Another company's placed station, its place taken by one of the buyer's (1849 §14.1). */
    Type.Object({ kind: Type.Literal('station'), stationId: Id }, { additionalProperties: false })
])
export const PurchaseAsset = Type.Union([
    ...OrdinaryPurchaseAsset.anyOf,
    Type.Object({ kind: Type.Literal('company'), companyId: Id }, { additionalProperties: false })
])
export type PurchaseAsset = Type.Static<typeof PurchaseAsset>
export const PurchaseOfferRequest = Type.Object(
    {
        companyId: Id,
        asset: PurchaseAsset,
        seller: Owner,
        price: Type.Integer({ minimum: 1 })
    },
    { additionalProperties: false }
)
export type PurchaseOfferRequest = Type.Static<typeof PurchaseOfferRequest>
const OfferParties = {
    id: Id,
    seller: Owner,
    price: Type.Integer({ minimum: 1 }),
    /** The player answering for the buyer: the buying company's president, or the buyer. */
    buyerPlayerId: Id,
    sellerPlayerId: Id
}
export const PurchaseOffer = Type.Object(
    {
        ...OfferParties,
        buyer: Type.Object(
            { kind: Type.Literal('company'), companyId: Id },
            { additionalProperties: false }
        ),
        asset: PurchaseAsset
    },
    { additionalProperties: false }
)
export type PurchaseOffer = Type.Static<typeof PurchaseOffer>
/** A player's offer, during their stock turn, for a private another player owns. */
export const PlayerPurchaseOffer = Type.Object(
    {
        ...OfferParties,
        buyer: Type.Object(
            { kind: Type.Literal('player'), playerId: Id },
            { additionalProperties: false }
        ),
        asset: Type.Object(
            { kind: Type.Literal('private'), privateCompanyId: Id },
            { additionalProperties: false }
        )
    },
    { additionalProperties: false }
)
export type PlayerPurchaseOffer = Type.Static<typeof PlayerPurchaseOffer>
/** The offer awaiting its seller's answer: a company's purchase or a player's. */
export const PendingPurchaseOffer = Type.Union([PurchaseOffer, PlayerPurchaseOffer])
export const OrdinaryPurchaseOffer = Type.Object(
    { ...PurchaseOffer.properties, asset: OrdinaryPurchaseAsset },
    { additionalProperties: false }
)
export const OrdinaryPendingPurchaseOffer = Type.Union([OrdinaryPurchaseOffer, PlayerPurchaseOffer])
export type PendingPurchaseOffer = Type.Static<typeof PendingPurchaseOffer>
export const PurchaseEffects = Type.Object(
    {
        assets: Type.Optional(AssetTransfer),
        stations: Type.Optional(StationTransfer),
        /** What the buyer paid beyond the price, such as a fee to the bank. */
        charges: Type.Optional(Type.Array(CashPayment))
    },
    { additionalProperties: false }
)
export type PurchaseEffects = Type.Static<typeof PurchaseEffects>
/** The request a company's offer was made with, for re-evaluating it when it is answered. */
export function companyOfferRequest(offer: PurchaseOffer): PurchaseOfferRequest {
    return {
        companyId: offer.buyer.companyId,
        asset: offer.asset,
        seller: offer.seller,
        price: offer.price
    }
}
export function isCompanyPurchaseOffer(offer: PendingPurchaseOffer): offer is PurchaseOffer {
    return offer.buyer.kind === 'company'
}
/**
 * The prices an asset may change hands at: from the minimum, to the maximum where there is one,
 * in multiples of ``multipleOf`` where given, as 1860's trains go for multiples of £10.
 */
export type PriceRange = { minimum: number; maximum?: number; multipleOf?: number }

export interface TransferRules {
    charters: CompanyCharters
    /** Whether a company may be bought whole, as 1846's independents are. */
    companyAcquisitions?: boolean
    /** Whether trains waiting to rust after a run may be sold, as 1839's R trains (§8.3.5). */
    tradesObsoleteTrains?: true
    /** Whether a company may buy another's station token, as 1849's variant allows (§14.1). */
    stationPurchases?: true
    operatingCompany(state: CompanyDecisionState): string | undefined
    canPurchase(state: CompanyDecisionState, companyId: string, asset: PurchaseAsset): boolean
    /** The prices the asset may change hands at. */
    priceRange(
        state: CompanyDecisionState,
        companyId: string,
        asset: PurchaseAsset
    ): PriceRange | undefined
    afterPurchase(state: CompanyDecisionState, offer: PurchaseOffer): PurchaseEffects | void
    /**
     * Who makes up a price the buyer's treasury cannot cover, in order, and the highest price
     * they may fund; undefined when the treasury must pay alone.
     */
    purchaseFunding?(
        state: CompanyDecisionState,
        companyId: string,
        asset: PurchaseAsset
    ): PurchaseFunding | undefined
}
export type PurchaseFunding = { contributors: readonly Owner[]; maximumPrice: number }
export function assetOwner(
    state: CompanyDecisionState,
    charters: CompanyCharters,
    asset: PurchaseAsset,
    rules: Pick<TransferRules, 'tradesObsoleteTrains'> = {}
): Owner | undefined {
    if (asset.kind === 'company') {
        const company = state.companies.find((item) => item.id === asset.companyId)
        const shareCount = company && companyShareCount(state, charters, company.id)
        if (!company || company.closed || !shareCount) return undefined
        const shares = state.certificates.filter(
            (certificate) => certificate.companyId === company.id
        )
        const first = shares[0]
        if (!first || first.owner.kind !== 'player') return undefined
        const owner = first.owner
        return shares.every(
            (certificate) => certificate.kind === 'share' && sameOwner(certificate.owner, owner)
        ) && totalCertificateShares(shares) === shareCount
            ? owner
            : undefined
    }
    if (asset.kind === 'station') {
        const station = state.stations.find((item) => item.id === asset.stationId)
        if (station?.status !== 'placed') return undefined
        const company = state.companies.find((item) => item.id === station.companyId)
        return company && !company.closed ? { kind: 'company', companyId: company.id } : undefined
    }
    if (asset.kind === 'private') {
        const company = state.companies.find((item) => item.id === asset.privateCompanyId)
        return company?.kind === 'private' && !company.closed
            ? privateOwner(state, company.id)
            : undefined
    }
    const train = state.trainInventory.trains.find((item) => item.id === asset.trainId)
    return train?.status === 'owned' && (trainCanBeTraded(train) || rules.tradesObsoleteTrains)
        ? train.owner
        : undefined
}
export function evaluatePurchaseOffer(
    state: CompanyDecisionState,
    request: PurchaseOfferRequest,
    rules: TransferRules,
    trains: TrainRules
):
    | { buyerPlayerId: string; sellerPlayerId: string; reason?: never }
    | { reason: string; buyerPlayerId?: never; sellerPlayerId?: never } {
    if (rules.operatingCompany(state) !== request.companyId)
        return { reason: 'Only the operating company may make a purchase offer.' }
    if (request.asset.kind === 'station' && !rules.stationPurchases)
        return { reason: 'Station tokens are not bought in this game.' }
    if (!rules.canPurchase(state, request.companyId, request.asset))
        return { reason: 'This asset cannot be purchased at this point in the turn.' }
    const buyer = state.companies.find((item) => item.id === request.companyId)
    const buyerPlayerId =
        buyer && !buyer.closed ? controllingOwner(state, buyer.id)?.playerId : undefined
    const owner = assetOwner(state, rules.charters, request.asset, rules)
    if (
        !owner ||
        !sameOwner(owner, request.seller) ||
        sameOwner(owner, { kind: 'company', companyId: request.companyId })
    )
        return { reason: 'The seller no longer owns an eligible asset.' }
    const sellerPlayerId =
        owner.kind === 'player'
            ? owner.playerId
            : owner.kind === 'company'
              ? controllingOwner(state, owner.companyId)?.playerId
              : undefined
    if (!buyerPlayerId || !sellerPlayerId)
        return { reason: 'Both parties must have a controlling player.' }
    const range = rules.priceRange(state, request.companyId, request.asset)
    if (
        !range ||
        !Number.isInteger(request.price) ||
        request.price < range.minimum ||
        (range.maximum !== undefined && request.price > range.maximum) ||
        (range.multipleOf !== undefined && request.price % range.multipleOf !== 0)
    )
        return { reason: 'This purchase or price is not permitted.' }
    if (!canFund(state, request, rules)) return { reason: 'The buyer cannot afford the offer.' }
    if (request.asset.kind === 'train') {
        if (owner.kind !== 'company')
            return { reason: 'Intercompany trains must belong to another company.' }
        if (state.companies.find((item) => item.id === owner.companyId)?.closed)
            return { reason: 'A closed company cannot sell trains.' }
        if (
            trainsCountingForLimit(state, trains, request.companyId).length >=
            trains.trainLimit(state, request.companyId)
        )
            return { reason: 'The buyer is at its train limit.' }
        const { trainId } = request.asset
        const train = state.trainInventory.trains.find((train) => train.id === trainId)
        const limitReason =
            train && trains.limitReason?.(state, request.companyId, train.definitionId)
        if (limitReason) return { reason: limitReason }
    }
    return { buyerPlayerId, sellerPlayerId }
}
export function settlePurchaseOffer(
    state: CompanyDecisionState,
    offer: PurchaseOffer,
    rules: TransferRules,
    trains: TrainRules
): { payments: CashPayment[]; effects?: PurchaseEffects } {
    const request = companyOfferRequest(offer)
    const evaluation = evaluatePurchaseOffer(state, request, rules, trains)
    assert(
        evaluation.buyerPlayerId === offer.buyerPlayerId &&
            evaluation.sellerPlayerId === offer.sellerPlayerId,
        evaluation.reason ?? 'Decision authority has changed'
    )
    const owner = offer.buyer
    settleCashPayments(state, [
        ...fundingContributions(state, request, rules),
        { from: owner, to: offer.seller, amount: offer.price }
    ])
    const asset = offer.asset
    const payments: CashPayment[] = []
    if (asset.kind === 'train') {
        const train = state.trainInventory.trains.find((item) => item.id === asset.trainId)
        assert(train?.status === 'owned', 'The train must still be owned')
        payments.push(
            ...settleTrainDepartures(state, trains, [
                {
                    trainId: train.id,
                    definitionId: train.definitionId,
                    cause: 'purchase',
                    owner: { ...train.owner }
                }
            ])
        )
        train.owner = owner
        closePrivatesOnTrainPurchase(state, trains, offer.buyer.companyId)
    } else if (asset.kind === 'station') {
        const sold = state.stations.find((item) => item.id === asset.stationId)
        assert(sold?.status === 'placed', 'A bought station is still placed')
        const buyerId = offer.buyer.companyId
        const replacement = state.stations.find(
            (item) => item.companyId === buyerId && item.status === 'available'
        )
        assertExists(replacement, 'The buyer has a station to put in its place')
        // The seller's station goes back to its charter (1849 §14.1).
        state.stations = state.stations.map((item) =>
            item.id === sold.id
                ? { id: sold.id, companyId: sold.companyId, status: 'available' }
                : item.id === replacement.id
                  ? {
                        id: replacement.id,
                        companyId: buyerId,
                        status: 'placed',
                        position: sold.position
                    }
                  : item
        )
    } else if (asset.kind === 'private') {
        const certificate = state.certificates.find(
            (item) => item.kind === 'private' && item.companyId === asset.privateCompanyId
        )
        assertExists(certificate, 'The private must remain open')
        certificate.owner = owner
        delete certificate.poolId
    } else {
        for (const certificate of state.certificates)
            if (certificate.companyId === asset.companyId) {
                certificate.owner = owner
                delete certificate.poolId
            }
    }
    const effects = rules.afterPurchase(state, offer)
    return { payments, ...(effects ? { effects } : {}) }
}

function canFund(
    state: CompanyDecisionState,
    request: PurchaseOfferRequest,
    rules: TransferRules
): boolean {
    const highest = highestFundedPrice(state, request.companyId, request.asset, rules)
    return highest !== undefined && request.price <= highest
}

function highestFundedPrice(
    state: CompanyDecisionState,
    companyId: string,
    asset: PurchaseAsset,
    rules: TransferRules
): number | undefined {
    const treasury = cashOwnedBy(state, { kind: 'company', companyId })
    if (treasury === undefined) return undefined
    if (treasury === 'unlimited') return Infinity
    const funding = rules.purchaseFunding?.(state, companyId, asset)
    if (!funding) return treasury
    const pooled = funding.contributors.reduce(
        (sum, owner) => sum + finiteCashOwnedBy(state, owner),
        treasury
    )
    return Math.max(treasury, Math.min(funding.maximumPrice, pooled))
}

/** The title's prices for the asset, up to the highest the company can fund. */
export function fundedPriceRange(
    state: CompanyDecisionState,
    companyId: string,
    asset: PurchaseAsset,
    rules: TransferRules
): PriceRange | undefined {
    const range = rules.priceRange(state, companyId, asset)
    const funded = highestFundedPrice(state, companyId, asset, rules)
    if (!range || funded === undefined) return undefined
    const highest = Math.min(range.maximum ?? Infinity, funded)
    if (highest === Infinity) return range
    const multipleOf = range.multipleOf ?? 1
    return { ...range, maximum: Math.floor(highest / multipleOf) * multipleOf }
}

export function fundingContributions(
    state: CompanyDecisionState,
    offer: PurchaseOfferRequest,
    rules: TransferRules
): CashPayment[] {
    const buyer = { kind: 'company', companyId: offer.companyId } as const
    let shortfall = offer.price - finiteCashOwnedBy(state, buyer)
    if (shortfall <= 0) return []
    const funding = rules.purchaseFunding?.(state, offer.companyId, offer.asset)
    assertExists(funding, 'A purchase beyond the treasury requires funding')
    return funding.contributors.flatMap((owner) => {
        const amount = Math.min(shortfall, finiteCashOwnedBy(state, owner))
        shortfall -= amount
        return amount ? [{ from: owner, to: buyer, amount }] : []
    })
}
