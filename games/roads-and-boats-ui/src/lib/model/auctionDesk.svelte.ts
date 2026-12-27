import {
    ActionType,
    AddToLot,
    BID_STEP,
    Bid,
    goodsInPlay,
    lowestBid,
    type Good
} from '@tabletop/roads-and-boats'
import type { RoadsAndBoatsGameSession } from './session.svelte.js'

export class AuctionDesk {
    readonly step = BID_STEP

    constructor(private readonly session: RoadsAndBoatsGameSession) {}

    filling: boolean = $derived.by(() => this.session.canAct(ActionType.AddToLot))
    bidding: boolean = $derived.by(() => this.session.canAct(ActionType.Bid))
    goodsInPlay: Good[] = $derived.by(() => goodsInPlay(this.session.gameState))
    toAdd: Good = $derived.by(() => this.session.chosen('lotGood') ?? this.goodsInPlay[0])

    chooseGood(good: Good) {
        this.session.choose('lotGood', good)
    }

    async addTo(lotId: string) {
        const { session } = this
        if (!this.filling) return
        await session.submit(session.createPlayerAction(AddToLot, { lotId, good: this.toAdd }))
    }

    lowestBidOn(lotId: string): number {
        return lowestBid(this.session.gameState, lotId)
    }

    priceOf(lotId: string): number {
        const raised = this.session.chosen('raised')
        return Math.max(this.lowestBidOn(lotId), raised?.lotId === lotId ? raised.price : 0)
    }

    raise(lotId: string, price: number) {
        this.session.choose('raised', { lotId, price })
    }

    async bidOn(lotId: string) {
        const { session } = this
        if (!this.bidding) return
        await session.submit(session.createPlayerAction(Bid, { lotId, price: this.priceOf(lotId) }))
    }
}
