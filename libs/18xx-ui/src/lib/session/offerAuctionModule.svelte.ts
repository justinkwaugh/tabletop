import { assert } from '@tabletop/common'
import {
    BidOnAuctionLot,
    OfferAuction,
    OfferAuctionLot,
    PassAuction,
    type EighteenXXTitleRules,
    type OfferAuctionState
} from '@tabletop/18xx'
import type { OfferAuctionSelection } from '../auctions/auctionSelection.js'
import type { ModuleSession } from './moduleSession.js'
import { singleChoice } from './stagedSelection.svelte.js'

export type OfferAuctionSession = ModuleSession<
    OfferAuctionState,
    Pick<EighteenXXTitleRules, 'offerAuctionRules'>
>

export class OfferAuctionModule {
    readonly choice = singleChoice<OfferAuctionSelection>()
    constructor(private readonly session: OfferAuctionSession) {}

    model = $derived.by(() =>
        this.session.state.offerAuction && this.session.rules.offerAuctionRules
            ? new OfferAuction(this.session.state, this.session.rules.offerAuctionRules)
            : undefined
    )
    active = $derived.by(() => !!this.model && !this.model.auction.completed)
    ownTurn = $derived.by(
        () =>
            this.session.validActionTypes.includes('OfferAuctionLot') ||
            this.session.validActionTypes.includes('PassAuction')
    )
    selection = $derived.by(() =>
        !this.session.selectionsVisible || !this.active || !this.ownTurn
            ? undefined
            : this.choice.value('choice')
    )
    canAct = $derived.by(() => this.session.interactive && this.ownTurn)
    /** Only the lot on offer takes bids. */
    takesBids(lotId: string): boolean {
        return this.active && this.model?.auction.bidding?.lotId === lotId
    }

    select(lotId: string) {
        assert(this.canAct && this.model, 'Auction selection is unavailable')
        this.choice.choose('choice', {
            lotId,
            ...(this.model.auction.bidding ? { amount: this.model.minimumBid } : {})
        })
    }
    setBid(amount: number) {
        const offer = this.choice.value('choice')
        assert(offer && this.canAct, 'Select a bid')
        this.choice.choose('choice', { ...offer, amount })
    }
    /** The bid on the lot offered, at its minimum until changed. */
    get bidAmount(): number | undefined {
        return this.model?.auction.bidding
            ? (this.selection?.amount ?? this.model.minimumBid)
            : undefined
    }
    canBid(playerId: string, amount: number): boolean {
        const lotId = this.model?.auction.bidding?.lotId
        return this.canAct && !!lotId && !!this.model?.canBid(playerId, lotId, amount)
    }
    changeBid(amount: number) {
        const lotId = this.model?.auction.bidding?.lotId
        assert(lotId, 'No lot is offered')
        if (!this.selection) this.select(lotId)
        this.setBid(amount)
    }
    async bid() {
        assert(this.bidAmount !== undefined, 'No lot is offered')
        this.changeBid(this.bidAmount)
        await this.confirm()
    }
    async offerLot(lotId: string) {
        this.select(lotId)
        await this.confirm()
    }
    async confirm() {
        const selection = this.selection
        assert(this.canAct && selection && this.model, 'Select an offer or bid')
        if (this.model.auction.bidding) {
            assert(selection.amount !== undefined, 'Enter a bid')
            await this.session.applyAction(
                this.session.createPlayerAction(BidOnAuctionLot, {
                    lotId: selection.lotId,
                    amount: selection.amount
                })
            )
        } else
            await this.session.applyAction(
                this.session.createPlayerAction(OfferAuctionLot, { lotId: selection.lotId })
            )
    }
    async passBidding() {
        this.choice.clear()
        await this.pass()
    }
    async pass() {
        assert(this.canAct && !this.selection, 'Finish the auction selection')
        await this.session.applyAction(this.session.createPlayerAction(PassAuction, {}))
    }
}
