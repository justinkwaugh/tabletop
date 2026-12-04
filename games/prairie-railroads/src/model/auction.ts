import * as Type from 'typebox'
import { SimpleAuction } from '@tabletop/common'
import { RailroadId } from '../maps/types.js'

export enum AuctionKind {
    InitialOffering = 'InitialOffering',
    OfferStock = 'OfferStock'
}

export type ShareAuction = Type.Static<typeof ShareAuction>
export const ShareAuction = Type.Object({
    kind: Type.Enum(AuctionKind),
    railroadId: Type.Enum(RailroadId),
    // The player offering one of their own shares; absent when the share comes from the railroad.
    sellerId: Type.Optional(Type.String()),
    bidding: SimpleAuction
})

// An initial offering hands the share to its opener for free when nobody bids.
export function goesFreeToOpener(kind: AuctionKind): boolean {
    return kind === AuctionKind.InitialOffering
}
