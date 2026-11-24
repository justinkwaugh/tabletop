import {
    AuctionKind,
    type HydratedPrairieGameState,
    type RailroadId,
    type ShareOffer
} from '@tabletop/prairie-railroads'
import type { AuctionView } from '$lib/model/session.svelte.js'

export type AuctionTerms =
    // The initial offering: who opened it, and the smallest bid.
    | { openerId: string | undefined; minimum: number }
    // An Offer Stock auction: the smallest bid, and the player selling, when the share is theirs.
    | { minimum: number; sellerId: string | undefined }

export function auctionTerms(view: AuctionView): AuctionTerms {
    return view.kind === AuctionKind.InitialOffering
        ? { openerId: view.openerId, minimum: view.minimum }
        : { minimum: view.minimum, sellerId: view.sellerId }
}

export type ShareOfferChoice = { railroadId: RailroadId; minimum: number }

// The shares the player may put up: a railroad's own first, then their own under "Yours".
export function shareOfferChoices(
    state: HydratedPrairieGameState,
    offers: readonly ShareOffer[]
): { treasury: ShareOfferChoice[]; yours: ShareOfferChoice[] } {
    const choice = (offer: ShareOffer) => ({
        railroadId: offer.railroadId,
        minimum: state.minimumBid(offer.railroadId)
    })
    return {
        treasury: offers.filter((offer) => !offer.ownShare).map(choice),
        yours: offers.filter((offer) => offer.ownShare).map(choice)
    }
}
