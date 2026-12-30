import * as Type from 'typebox'
import { assert, assertExists, Visibility } from '@tabletop/common'
import { bidValue, Contract, ContractBid, isWellFormedBid } from '../components/contracts.js'

export type HighBid = Type.Static<typeof HighBid>
export const HighBid = Type.Object({
    playerId: Type.String(),
    bid: ContractBid
})

// A pass over the gök that is the last bid. Only the passer knows the low guards they held until
// the gök is won.
export type GokPass = Type.Static<typeof GokPass>
export const GokPass = Type.Object({
    playerId: Type.String(),
    // Suits with a low guard the passer should hold.
    needed: Type.Integer({ minimum: 1, maximum: 2 }),
    held: Visibility.protect(Type.Integer({ minimum: 0, maximum: 4 }), {
        policy: Visibility.Policy.Owner
    })
})

export type Auction = Type.Static<typeof Auction>
export const Auction = Type.Object({
    passedIds: Type.Array(Type.String()),
    high: Type.Optional(HighBid),
    // The passes over the last bid, while it is gök.
    gokPasses: Type.Array(GokPass)
})

export function newAuction(): Auction {
    return { passedIds: [], gokPasses: [] }
}

// `seats` lists the players from Forehand clockwise, which is also their precedence for equal
// bids; `ladder` the bids the game offers, lowest first; `bidderId` the player whose turn it is.
export class AuctionRules {
    constructor(
        private readonly auction: Auction,
        private readonly seats: readonly string[],
        private readonly ladder: readonly ContractBid[],
        private readonly bidderId: string | undefined
    ) {}

    isOver(): boolean {
        return this.auction.passedIds.length === this.seats.length - 1
    }

    // Pagat: a bid must be higher than the last, unless the bidder comes before its bidder in
    // precedence, who may hold it.
    canBid(playerId: string, bid: ContractBid): boolean {
        if (this.isOver() || playerId !== this.bidderId || !isWellFormedBid(bid)) {
            return false
        }
        if (!this.ladder.some((offered) => bidValue(offered) === bidValue(bid))) {
            return false
        }
        const high = this.auction.high
        if (high === undefined) {
            return true
        }
        const value = bidValue(bid)
        const highValue = bidValue(high.bid)
        return value > highValue || (value === highValue && this.precedes(playerId, high.playerId))
    }

    biddable(playerId: string): ContractBid[] {
        return this.ladder.filter((bid) => this.canBid(playerId, bid))
    }

    // Pagat: Forehand opens and may not pass.
    canPass(playerId: string): boolean {
        return !this.isOver() && playerId === this.bidderId && this.auction.high !== undefined
    }

    bid(playerId: string, bid: ContractBid) {
        assert(this.canBid(playerId, bid), `${playerId} may not bid ${bid.contract}`)
        this.auction.high = { playerId, bid }
        this.auction.gokPasses = []
    }

    // Pagat and Gallardo: the first to pass over a gök should hold low guards in two suits, the
    // second in one. Outbidding or holding the gök starts the count again.
    lowGuardsNeeded(playerId: string): number | undefined {
        if (!this.canPass(playerId) || this.auction.high?.bid.contract !== Contract.Gok) {
            return undefined
        }
        return this.auction.gokPasses.length === 0 ? 2 : 1
    }

    // `lowGuards` counts the suits in which the passer holds a low guard; it is asked only over a
    // gök, as only then does the hand matter.
    pass(playerId: string, lowGuards: () => number) {
        assert(this.canPass(playerId), `${playerId} may not pass`)
        const needed = this.lowGuardsNeeded(playerId)
        if (needed !== undefined) {
            this.auction.gokPasses.push({ playerId, needed, held: lowGuards() })
        }
        this.auction.passedIds.push(playerId)
    }

    winner(): HighBid {
        assert(this.isOver(), 'The auction is not over')
        const high = this.auction.high
        assertExists(high, 'Forehand always bids')
        return high
    }

    private precedes(playerId: string, otherId: string): boolean {
        return this.seats.indexOf(playerId) < this.seats.indexOf(otherId)
    }
}
