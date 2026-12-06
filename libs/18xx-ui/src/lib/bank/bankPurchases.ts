import {
    nextOperatingCompany,
    sameOwner,
    type AccessRightSale,
    type TrainPurchaseDetails
} from '@tabletop/18xx'
import { counted } from '../presentation/count.js'
import type { EighteenXXSessionView } from '../session/eighteenXXSession.svelte.js'
import type { CompanyTrades } from '../session/stockModule.svelte.js'

/** One press that buys from the bank at once. */
export type BankPurchase = { label: string; price: number; note?: string; buy: () => unknown }

/** A right or token the bank sells, with the purchases the operating company may make now. */
export type BankRight = AccessRightSale & {
    id: string
    name: string
    purchases: readonly BankPurchase[]
}

export type BankRow =
    | { kind: 'share'; companyId: string }
    | { kind: 'lot'; lotId: string }
    | { kind: 'right'; right: BankRight }
    | { kind: 'train'; definitionIds: readonly string[]; discarded: boolean }

/** What a row of the bank card lets the viewer buy now, and the names its popover shows. */
export type BankRowOffer = {
    key: string
    name: string
    heading: string
    shareTrades?: CompanyTrades
    purchases: readonly BankPurchase[]
}

export function bankRowOffer(session: EighteenXXSessionView, row: BankRow): BankRowOffer {
    switch (row.kind) {
        case 'share': {
            const name = session.companyName(row.companyId)
            const shareTrades = marketShareTrades(session, row.companyId)
            return {
                key: `share:${row.companyId}`,
                name: `${name} shares`,
                heading: name,
                ...(shareTrades ? { shareTrades } : {}),
                purchases: []
            }
        }
        case 'lot': {
            const name = session.companyName(row.lotId)
            return {
                key: `lot:${row.lotId}`,
                name,
                heading: name,
                purchases: lotPurchases(session, row.lotId)
            }
        }
        case 'right':
            return {
                key: `right:${row.right.id}`,
                name: row.right.name,
                heading: forOperatingCompany(session, row.right.name),
                purchases: row.right.purchases
            }
        case 'train': {
            const name = row.definitionIds
                .map((id) => session.trainDepot.trainDefinition(id).name)
                .join(' / ')
            return {
                key: `train:${row.discarded}:${row.definitionIds.join(',')}`,
                name,
                heading: forOperatingCompany(session, name),
                purchases: trainPurchases(session, row.definitionIds, row.discarded)
            }
        }
    }
}

export function buyable(offer: BankRowOffer): boolean {
    return !!offer.shareTrades || offer.purchases.length > 0
}

function forOperatingCompany(session: EighteenXXSessionView, name: string): string {
    const companyId = nextOperatingCompany(session.gameState)
    return companyId ? `${name} for ${session.companyName(companyId)}` : name
}

/** The bank pool's shares of a company the player may buy now, as the company card trades them. */
function marketShareTrades(
    session: EighteenXXSessionView,
    companyId: string
): CompanyTrades | undefined {
    const trades = session.stock.companyTrades(companyId)
    const offers = trades.offers.filter(
        ({ certificate }) => certificate.poolId === session.presentation.marketPoolId
    )
    const buyers = trades.buyers.filter((buyer) =>
        offers.some(({ purchases }) =>
            purchases.some(({ request }) => sameOwner(request.buyer, buyer))
        )
    )
    return offers.length ? { buyers, offers, sales: [] } : undefined
}

/** The lot's purchase at its price, in an auction or sale under way or a title's stock turn. */
function lotPurchases(session: EighteenXXSessionView, lotId: string): BankPurchase[] {
    const { waterfall, descendingSale, stock } = session
    const playerId = session.myPlayer?.id
    const model = waterfall.active ? waterfall.model : undefined
    if (model && playerId && waterfall.canAct && !waterfall.contest) {
        return waterfall.buyOnlyLotIds.includes(lotId) && model.canPurchase(playerId, lotId)
            ? [{ label: 'Buy', price: model.price(lotId), buy: () => waterfall.buy(lotId) }]
            : []
    }
    const lot = descendingSale.lots.find(({ id }) => id === lotId)
    if (lot && descendingSale.canBuy(lotId))
        return [{ label: 'Buy', price: lot.price, buy: () => descendingSale.buy(lotId) }]
    const trade = stock.privatePurchases.find(({ privateCompanyId }) => privateCompanyId === lotId)
    if (!trade || session.busy) return []
    return [
        {
            label: 'Buy',
            price: trade.price,
            ...(trade.note ? { note: trade.note } : {}),
            buy: () => stock.tradePrivate(trade)
        }
    ]
}

/**
 * The operating company's purchases of the row's trains from the depot or the discarded ones,
 * with those a title sells through an Action of its own.
 */
function trainPurchases(
    session: EighteenXXSessionView,
    definitionIds: readonly string[],
    discarded: boolean
): BankPurchase[] {
    const titlePurchases = discarded
        ? []
        : definitionIds.flatMap((id) => session.bankTrainPurchases[id] ?? [])
    return [...familyTrainPurchases(session, definitionIds, discarded), ...titlePurchases]
}

function familyTrainPurchases(
    session: EighteenXXSessionView,
    definitionIds: readonly string[],
    discarded: boolean
): BankPurchase[] {
    const { trainBuying } = session
    if (!trainBuying.canBuy) return []
    const choices = discarded
        ? trainBuying.marketOffers.flatMap(({ details }) => (details ? [details] : []))
        : trainBuying.currentDepotOffers.flatMap(({ evaluation }) =>
              evaluation.details ? [evaluation.details] : []
          )
    const seen = new Set<string>()
    return choices.flatMap((details) => {
        const key = `${details.definitionId}:${details.price}`
        if (!definitionIds.includes(details.definitionId) || seen.has(key)) return []
        seen.add(key)
        const note = discarded ? undefined : borrowingNote(session, details)
        return [
            {
                label: session.trainDepot.trainDefinition(details.definitionId).name,
                price: details.price,
                ...(note ? { note } : {}),
                buy: () => trainBuying.buy(details)
            }
        ]
    })
}

function borrowingNote(
    session: EighteenXXSessionView,
    details: TrainPurchaseDetails
): string | undefined {
    const borrowing = session.trainBuying.borrowing(details)
    if (borrowing?.fallsShort) return 'no train'
    return borrowing?.loans ? `borrows ${counted(borrowing.loans, 'loan')}` : undefined
}
