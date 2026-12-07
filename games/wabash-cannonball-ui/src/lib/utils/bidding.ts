// The bids a bidder may make: from the smallest bid to their cash.
export type BidRange = { lowest: number; highest: number }

export function stepBid(amount: number, step: number, range: BidRange): number {
    return Math.min(range.highest, Math.max(range.lowest, amount + step))
}

export function affordable(range: BidRange): boolean {
    return range.highest >= range.lowest
}
