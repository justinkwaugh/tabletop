import { assertExists } from '@tabletop/common'
import type { AuctionLot, EighteenXXState } from '@tabletop/18xx'
import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'

export function auctionLotDetail(
    session: EighteenXXSessionView,
    lot: AuctionLot,
    gameState: EighteenXXState = session.gameState
) {
    const company = session.privates.companies.find((item) => item.id === lot.id)
    const share = gameState.certificates.find((item) => item.id === lot.id && item.kind === 'share')
    const token =
        session.privateCompanyTokens[lot.id] ??
        (share ? session.mapView.stations[share.companyId] : undefined)
    const cardTokens = session.privateCardTokens[lot.id] ?? (token ? [token] : [])
    return { ...lot, company, share, token, cardTokens }
}

export function privateLotDetail(session: EighteenXXSessionView, lot: AuctionLot) {
    const detail = auctionLotDetail(session, lot)
    assertExists(detail.company, `Auction lot ${lot.id} must be a private company`)
    return { ...detail, company: detail.company }
}

/**
 * A lot that is a company: a private with its income, or a minor some titles auction beside
 * them, as 18MEX's, described by the title and earning no fixed income.
 */
export function companyLotDetail(session: EighteenXXSessionView, lot: AuctionLot) {
    if (session.privates.companies.some((item) => item.id === lot.id))
        return privateLotDetail(session, lot)
    const detail = auctionLotDetail(session, lot)
    const company = session.gameState.companies.find((item) => item.id === lot.id)
    assertExists(company, `Auction lot ${lot.id} must be a company`)
    const token = detail.token ?? session.mapView.stations[lot.id]
    return {
        ...detail,
        token,
        cardTokens: detail.cardTokens.length || !token ? detail.cardTokens : [token],
        company: { ...company, revenue: 0, description: session.privates.description(lot.id) }
    }
}

export function auctionLotDetails(session: EighteenXXSessionView, lotIds: readonly string[]) {
    const model = session.offers.model
    assertExists(model, 'Offer lots require an offer auction')
    return lotIds
        .map((id) => {
            const lot = model.lots.find((item) => item.id === id)
            assertExists(lot, 'Offer pile requires an auction lot')
            return auctionLotDetail(session, lot)
        })
        .sort((a, b) => {
            if (a.price !== b.price) return a.price - b.price
            if (a.share?.kind === 'share' && b.share?.kind === 'share') {
                return (
                    a.share.companyId.localeCompare(b.share.companyId) ||
                    (a.share.number ?? 0) - (b.share.number ?? 0)
                )
            }
            return Number(!!a.share) - Number(!!b.share) || a.name.localeCompare(b.name)
        })
}

export type PrivateLotDetail = ReturnType<typeof privateLotDetail>

export function selectionLotDetail(
    session: EighteenXXSessionView,
    lotId: string
): PrivateLotDetail {
    const model = session.selectionAuction.model
    assertExists(model, 'Selection lots require a selection auction')
    const lot = model.lots.find((item) => item.id === lotId)
    assertExists(lot, `Selection auction lot ${lotId} must be known`)
    return privateLotDetail(session, lot)
}

export function descendingLotDetail(
    session: EighteenXXSessionView,
    lotId: string
): PrivateLotDetail {
    const model = session.descendingSale.model
    assertExists(model, 'Sale lots require a descending sale')
    const lot = model.lots.find((item) => item.id === lotId)
    assertExists(lot, `Sale lot ${lotId} must be known`)
    return privateLotDetail(session, lot)
}

export function selectionLotName(session: EighteenXXSessionView, lotId: string): string {
    return session.lotName(selectionLotDetail(session, lotId))
}
