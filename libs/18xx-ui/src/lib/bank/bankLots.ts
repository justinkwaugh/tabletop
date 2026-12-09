import type { EighteenXXState } from '@tabletop/18xx'
import type { BidBoxModule } from '../session/bidBoxModule.svelte.js'
import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
import { cardBids, type CardAuctions } from '../auctions/privateCardAuction.js'

/** A private, concession or minor the bank sells, at a price or, where it is auctioned, a bid. */
export type BankLot = { id: string; price: number; bid?: 'minimum' | { highBidderId: string } }
export type BankLotGroup = { heading: string; lots: BankLot[] }

type BankLotSession = CardAuctions & {
    bidBoxes: Pick<BidBoxModule, 'available' | 'lots' | 'openingBid'>
    gameState: EighteenXXState
    presentation: Pick<EighteenXXSessionView['presentation'], 'bankLots' | 'bankLotHeading'>
}

/** What the bank auctions or sells beside shares and trains, under a heading for each kind. */
export function bankLotGroups(session: BankLotSession): BankLotGroup[] {
    const lots = [
        ...auctionLots(session),
        ...boxedLots(session),
        ...(session.presentation.bankLots?.(session.gameState) ?? [])
    ]
    const groups: BankLotGroup[] = []
    for (const lot of lots) {
        const heading = lotHeading(session, lot.id)
        const group = groups.find((entry) => entry.heading === heading)
        if (group) group.lots.push(lot)
        else groups.push({ heading, lots: [lot] })
    }
    return groups
}

function lotHeading({ gameState, presentation }: BankLotSession, lotId: string): string {
    const titleHeading = presentation.bankLotHeading?.(lotId)
    if (titleHeading) return titleHeading
    const company = gameState.companies.find(({ id }) => id === lotId)
    return company?.kind === 'minor' ? 'Minors' : 'Privates'
}

function auctionLots(session: BankLotSession): BankLot[] {
    const { waterfall, selectionAuction, descendingSale } = session
    if (descendingSale.active) return descendingSale.lots.map(({ id, price }) => ({ id, price }))
    const waterfallModel = waterfall.active ? waterfall.model : undefined
    if (waterfallModel)
        return waterfallModel.auction.remainingLotIds.map((id) =>
            withHighBid(session, { id, price: waterfallModel.price(id) })
        )
    const selectionModel = selectionAuction.active ? selectionAuction.model : undefined
    if (!selectionModel) return []
    return selectionModel.auction.remainingLotIds.map((id) =>
        withHighBid(session, { id, price: selectionModel.minimumBid(id), bid: 'minimum' })
    )
}

function withHighBid(session: BankLotSession, lot: BankLot): BankLot {
    const [high] = cardBids(session, lot.id)
    return high ? { ...lot, price: high.amount, bid: { highBidderId: high.playerId } } : lot
}

function boxedLots({ bidBoxes }: BankLotSession): BankLot[] {
    if (!bidBoxes.available) return []
    return bidBoxes.lots.map(({ lotId, bids: [high] }) =>
        high
            ? { id: lotId, price: high.amount, bid: { highBidderId: high.playerId } }
            : { id: lotId, price: bidBoxes.openingBid(lotId), bid: 'minimum' }
    )
}
