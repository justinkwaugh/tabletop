// Turn order by sealed bids: every colour bids a card face down, all are shown at once, and the
// colours are seated by them. Titles say what a bid is worth and what a tie leads to.

export type RevealedBid = { factionId: number; cardId: number }

type Bidder = {
    readonly id: number
    readonly playerId: string
    readonly hasBid?: boolean
    openBid(): number | undefined
}

// Has the game wait on every player with a colour still to bid. False once all are in.
export function awaitBids(
    state: { activePlayerIds: string[] },
    bidders: readonly Bidder[]
): boolean {
    const waiting = bidders.filter((bidder) => bidder.hasBid !== true)
    state.activePlayerIds = [...new Set(waiting.map((bidder) => bidder.playerId))]
    return waiting.length > 0
}

// Turns every bid up: the cards bid, and the colours that held back.
export function openBids(bidders: readonly Bidder[]): {
    bids: RevealedBid[]
    heldBack: number[]
} {
    const bids: RevealedBid[] = []
    const heldBack: number[] = []
    for (const bidder of bidders) {
        const cardId = bidder.openBid()
        if (cardId === undefined) heldBack.push(bidder.id)
        else bids.push({ factionId: bidder.id, cardId })
    }
    return { bids, heldBack }
}

// The bidders with the strongest bid. One bidder wins; more tie.
export function strongestBidders<T>(bids: readonly T[], strength: (bid: T) => number): T[] {
    const best = Math.max(...bids.map(strength))
    return bids.filter((bid) => strength(bid) === best)
}

// Seats in turn order after the bids: `firstId`, who won, then the rest by the strengths each bid
// round by round. Colours level sit in the order they sat after the winner.
export function seatsByBid(
    seats: readonly number[],
    firstId: number,
    strengthsOf: (factionId: number) => readonly number[]
): number[] {
    const first = seats.indexOf(firstId)
    const others = [...seats.slice(first + 1), ...seats.slice(0, first)]
    return [firstId, ...others.toSorted((a, b) => compareStrengths(strengthsOf(b), strengthsOf(a)))]
}

// Strengths compared one by one, the first difference deciding; having bid beats not having.
export function compareStrengths(a: readonly number[], b: readonly number[]): number {
    for (let round = 0; round < Math.max(a.length, b.length); round++) {
        const difference = (a[round] ?? -1) - (b[round] ?? -1)
        if (difference !== 0) return difference
    }
    return 0
}
