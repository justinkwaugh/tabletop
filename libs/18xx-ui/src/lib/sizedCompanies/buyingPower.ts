import { PassableBidding } from '@tabletop/common'
import type { CandidateBuyer, CompanySale, SaleTerms } from '@tabletop/18xx'

/** What the acquisition round's company sales say about who could buy, as `CompanySales` does. */
export type BuyingPowerRules<S> = {
    candidateBuyers(state: S, targetId: string): CandidateBuyer[]
    buyerLimit(state: S, buyerId: string, sale: SaleTerms): number
    minimumBid(state: S, sale: CompanySale): number
    bidCeiling(state: S, sale: CompanySale, playerId: string): number
}

/** A company that could buy, the most it could pay, and whether that reaches the minimum bid. */
export type BuyerPower = CandidateBuyer & { limit: number; reaches: boolean }

/** A bidder's place in the bidding, the most they may bid, and their companies that could pay. */
export type BidderPower = {
    playerId: string
    status: 'high-bid' | 'passed' | 'to-bid' | 'in'
    /** The president of the company for sale, who may bid only the minimum. */
    ownsTarget: boolean
    ceiling: number
    /** Their companies that could pay the minimum, most they could pay first. */
    buyerIds: string[]
}

export type BuyingPower = { minimum: number; bidders: BidderPower[]; buyers: BuyerPower[] }

/**
 * Who could buy the company for sale, and for how much, as every player may see it. A sale its
 * president has yet to offer has no bidding to show.
 */
export function buyingPower<S>(
    rules: BuyingPowerRules<S>,
    state: S,
    sale: CompanySale,
    targetPresidentId: string | undefined,
    { offered = true }: { offered?: boolean } = {}
): BuyingPower {
    const minimum = rules.minimumBid(state, sale)
    const buyers = rules
        .candidateBuyers(state, sale.companyId)
        .map((candidate) => {
            const limit = candidate.zone ? 0 : rules.buyerLimit(state, candidate.companyId, sale)
            return { ...candidate, limit, reaches: !candidate.zone && limit >= minimum }
        })
        .toSorted((a, b) => b.limit - a.limit)
    const bidding = new PassableBidding(sale.bidding)
    const highBidderId = bidding.hasBid ? bidding.highBidderId : undefined
    const bidders = sale.bidding.participants.map(({ playerId, passed }): BidderPower => ({
        playerId,
        status: !offered
            ? 'in'
            : playerId === highBidderId
              ? 'high-bid'
              : passed
                ? 'passed'
                : playerId === bidding.currentBidderId
                  ? 'to-bid'
                  : 'in',
        ownsTarget: playerId === targetPresidentId,
        ceiling: rules.bidCeiling(state, sale, playerId),
        buyerIds: buyers
            .filter((buyer) => buyer.playerId === playerId && buyer.reaches)
            .map((buyer) => buyer.companyId)
    }))
    return { minimum, bidders, buyers }
}
