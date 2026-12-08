import type { MoneyFormat } from '../presentation/money.js'
import type { DescendingSaleModule } from '../session/descendingSaleModule.svelte.js'
import type { OfferAuctionModule } from '../session/offerAuctionModule.svelte.js'
import type { SelectionAuctionModule } from '../session/selectionAuctionModule.svelte.js'
import type { WaterfallAuctionModule } from '../session/waterfallAuctionModule.svelte.js'

export type CardAuctions = {
    myPlayer?: { id: string }
    companyName(companyId: string): string
    presentation: { money: MoneyFormat }
    waterfall: WaterfallAuctionModule
    selectionAuction: SelectionAuctionModule
    offers: OfferAuctionModule
    descendingSale: DescendingSaleModule
}

type CardBid = {
    amount: number
    increment: number
    cash?: number
    canBid: (amount: number) => boolean
    onChange: (amount: number) => void
    onBid: () => unknown
    canPass?: boolean
    onPass?: () => unknown
}

type CardButton = { label: string; name: string; disabled: boolean; click: () => unknown }

function biddingOn({ selectionAuction, offers }: CardAuctions, lotId: string) {
    const bidding = [selectionAuction, offers]
        .filter((auction) => auction.active)
        .map((auction) => auction.model?.auction.bidding)
        .find((entry) => entry?.lotId === lotId)
    return bidding?.auction
}

/** What a lot of the auction under way is worth, where the title's cards leave value out too. */
export function lotPrice(auctions: CardAuctions, lotId: string): number | undefined {
    const { waterfall, selectionAuction, offers, descendingSale } = auctions
    return [waterfall, selectionAuction, offers, descendingSale]
        .filter((auction) => auction.active)
        .flatMap((auction) => auction.model?.lots ?? [])
        .find((lot) => lot.id === lotId)?.price
}

export function cardBids(auctions: CardAuctions, lotId: string) {
    const reserved = auctions.waterfall.remainingLots.find(({ lot }) => lot.id === lotId)
    if (reserved) return reserved.bids
    return (biddingOn(auctions, lotId)?.participants ?? [])
        .flatMap(({ playerId, bid }) => (bid === undefined ? [] : [{ playerId, amount: bid }]))
        .sort((a, b) => b.amount - a.amount)
}

export function cardAwaitsBids(auctions: CardAuctions, lotId: string): boolean {
    const { waterfall, selectionAuction, offers } = auctions
    return (
        [waterfall, selectionAuction, offers].some((auction) => auction.takesBids(lotId)) &&
        !cardBids(auctions, lotId).length
    )
}

/** Opens or closes a private's bid, where the player on turn may start one on it. */
export function cardBidToggle(
    { myPlayer, waterfall, selectionAuction }: CardAuctions,
    lotId: string
): { label: string; open: boolean; toggle: () => void } | undefined {
    if (waterfall.active) {
        const model = waterfall.model
        if (!model || !myPlayer || !waterfall.canAct || waterfall.contest) return undefined
        if (
            !waterfall.takesBids(lotId) ||
            !model.canBid(myPlayer.id, lotId, model.minimumBid(lotId))
        )
            return undefined
        const open = waterfall.selection?.lotId === lotId
        return {
            label: 'Bid',
            open,
            toggle: () => (open ? waterfall.choice.clear() : waterfall.selectLot('bid', lotId))
        }
    }
    const model = selectionAuction.active ? selectionAuction.model : undefined
    if (
        !model ||
        model.auction.bidding ||
        !selectionAuction.takesBids(lotId) ||
        !selectionAuction.canNominate(lotId, model.minimumBid(lotId))
    )
        return undefined
    return {
        label: 'Auction',
        open: selectionAuction.selection?.lotId === lotId,
        toggle: () => selectionAuction.toggle(lotId)
    }
}

export function cardBid(auctions: CardAuctions, lotId: string): CardBid | undefined {
    const playerId = auctions.myPlayer?.id
    if (!playerId) return undefined
    const { waterfall, selectionAuction, offers } = auctions
    if (waterfall.active) return waterfallBid(waterfall, playerId, lotId)
    if (selectionAuction.active) return selectionBid(selectionAuction, playerId, lotId)
    if (offers.active) return offeredBid(offers, playerId, lotId)
    return undefined
}

function waterfallBid(
    waterfall: WaterfallAuctionModule,
    playerId: string,
    lotId: string
): CardBid | undefined {
    const model = waterfall.model
    if (!model || !waterfall.ownTurn) return undefined
    const bid = {
        increment: model.rules.increment,
        cash: model.availableCash(playerId, lotId),
        canBid: (amount: number) => waterfall.canAct && model.canBid(playerId, lotId, amount)
    }
    if (waterfall.contest) {
        if (waterfall.contest.lotId !== lotId || waterfall.raiseAmount === undefined)
            return undefined
        return {
            ...bid,
            amount: waterfall.raiseAmount,
            onChange: (amount) => waterfall.setRaise(amount),
            onBid: () => waterfall.raise(),
            canPass: waterfall.canAct,
            onPass: () => waterfall.pass()
        }
    }
    const staged = waterfall.selection
    if (staged?.kind !== 'bid' || staged.lotId !== lotId) return undefined
    return {
        ...bid,
        amount: staged.amount,
        onChange: (amount) => waterfall.setBid(amount),
        onBid: () => waterfall.confirm()
    }
}

function selectionBid(
    selectionAuction: SelectionAuctionModule,
    playerId: string,
    lotId: string
): CardBid | undefined {
    const model = selectionAuction.model
    if (!model || !selectionAuction.ownTurn) return undefined
    const bid = {
        increment: model.rules.increment,
        cash: model.cash(playerId)
    }
    const selected = selectionAuction.selection
    const staged = selected?.lotId === lotId ? selected : undefined
    if (model.auction.bidding) {
        const amount = selectionAuction.bidAmount
        if (model.auction.bidding.lotId !== lotId || amount === undefined) return undefined
        return {
            ...bid,
            amount,
            canBid: (value) => selectionAuction.canBid(value),
            onChange: (value) => selectionAuction.changeBid(value),
            onBid: () => selectionAuction.bid(amount),
            canPass: selectionAuction.canPass,
            onPass: () => selectionAuction.pass()
        }
    }
    if (!staged) return undefined
    return {
        ...bid,
        amount: staged.amount,
        canBid: (value) => selectionAuction.canNominate(lotId, value),
        onChange: (value) => selectionAuction.setBid(value),
        onBid: () => selectionAuction.nominate()
    }
}

function offeredBid(
    offers: OfferAuctionModule,
    playerId: string,
    lotId: string
): CardBid | undefined {
    const model = offers.model
    if (!model || !offers.ownTurn || model.auction.bidding?.lotId !== lotId) return undefined
    const amount = offers.bidAmount
    if (amount === undefined) return undefined
    return {
        amount,
        increment: model.rules.increment,
        cash: model.cash(playerId),
        canBid: (value) => offers.canBid(playerId, value),
        onChange: (value) => offers.changeBid(value),
        onBid: () => offers.bid(),
        canPass: offers.canAct,
        onPass: () => offers.passBidding()
    }
}

/** Who leads the bidding on the private up for auction, or who offered it before any bid. */
export function cardLeader(
    auctions: CardAuctions,
    lotId: string
): { label: string; playerId: string; bid?: number } | undefined {
    const { waterfall, offers } = auctions
    const contest = waterfall.active ? waterfall.contest : undefined
    if (contest?.lotId === lotId)
        return { label: 'High bidder', playerId: contest.highBidderId, bid: contest.highBid }
    const bidding = biddingOn(auctions, lotId)
    if (!bidding) return undefined
    const high = bidding.participants.find(
        ({ bid }) => bid !== undefined && bid === bidding.highBid
    )
    if (high) return { label: 'High bidder', playerId: high.playerId, bid: high.bid }
    const auctioneerId = offers.active ? offers.model?.auction.auctioneerId : undefined
    return auctioneerId ? { label: 'Offered by', playerId: auctioneerId } : undefined
}

/** What the player on turn can do with a private at once, such as buying it at its price. */
export function cardButtons(auctions: CardAuctions, lotId: string): CardButton[] {
    const { waterfall, offers, descendingSale } = auctions
    const playerId = auctions.myPlayer?.id
    const { money } = auctions.presentation
    const company = auctions.companyName(lotId)
    if (waterfall.active) {
        const model = waterfall.model
        if (!model || !playerId || !waterfall.ownTurn || waterfall.contest) return []
        if (!waterfall.buyOnlyLotIds.includes(lotId)) return []
        const price = money(model.price(lotId))
        return [
            {
                label: `Buy for ${price}`,
                name: `Buy ${company} for ${price}`,
                disabled: !waterfall.canAct || !model.canPurchase(playerId, lotId),
                click: () => waterfall.buy(lotId)
            }
        ]
    }
    if (offers.active) {
        const model = offers.model
        if (!model || !playerId || !offers.ownTurn) return []
        if (model.auction.bidding || !model.canOffer(playerId, lotId)) return []
        return [
            {
                label: 'Offer',
                name: `Offer ${company}`,
                disabled: !offers.canAct,
                click: () => offers.offerLot(lotId)
            }
        ]
    }
    const lot = descendingSale.ownTurn
        ? descendingSale.lots.find((entry) => entry.id === lotId)
        : undefined
    if (!lot) return []
    const price = money(lot.price)
    return [
        {
            label: `Buy for ${price}`,
            name: `Buy ${company} for ${price}`,
            disabled: !descendingSale.canBuy(lotId),
            click: () => descendingSale.buy(lotId)
        },
        {
            label: `−${money(lot.price - lot.loweredPrice || descendingSale.reduction)}`,
            name: `Lower ${company} to ${money(lot.loweredPrice)}`,
            disabled: !descendingSale.canLower(lotId),
            click: () => descendingSale.lower(lotId)
        }
    ]
}
