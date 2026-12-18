import {
    GOODS,
    Menu,
    RURAL_AREA,
    STOCK_GOODS,
    goodsTotal,
    houseLabel,
    offerPreference,
    priceFactor,
    type Good,
    type Goods,
    type Offer,
    type Sale
} from '@tabletop/food-chain-magnate'
import type { BoundingBox, RectangleDimensions } from '@tabletop/common'

function overlap(a: BoundingBox, b: BoundingBox): number {
    const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
    const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
    return width > 0 && height > 0 ? width * height : 0
}

function clamp(value: number, low: number, high: number): number {
    return Math.max(low, Math.min(high, value))
}

export function placeTag(
    around: BoundingBox,
    size: RectangleDimensions,
    taken: readonly BoundingBox[],
    within: BoundingBox,
    gap = 3
): BoundingBox {
    const middleX = around.x + around.width / 2 - size.width / 2
    const middleY = around.y + around.height / 2 - size.height / 2
    const above = around.y - gap - size.height
    const below = around.y + around.height + gap
    const right = around.x + around.width + gap
    const left = around.x - gap - size.width
    const candidates = [
        { x: middleX, y: above },
        { x: middleX, y: below },
        { x: right, y: middleY },
        { x: left, y: middleY },
        { x: right, y: above },
        { x: left, y: above },
        { x: right, y: below },
        { x: left, y: below }
    ].map((spot) => ({
        ...size,
        x: clamp(spot.x, within.x, within.x + within.width - size.width),
        y: clamp(spot.y, within.y, within.y + within.height - size.height)
    }))
    const covered = (box: BoundingBox) =>
        [around, ...taken].reduce((sum, other) => sum + overlap(box, other), 0)
    return candidates.reduce((best, box) => (covered(box) < covered(best) ? box : best))
}

// A tag laid across the top or bottom edge of a piece so most of the piece still shows: half
// of the tag on it, and never more than a quarter of the piece under it.
export function straddleTag(
    piece: BoundingBox,
    size: RectangleDimensions,
    edge: 'top' | 'bottom',
    within: BoundingBox
): BoundingBox {
    const lap = Math.min(size.height / 2, piece.height / 4)
    const top = edge === 'top' ? piece.y + lap - size.height : piece.y + piece.height - lap
    return {
        ...size,
        x: clamp(
            piece.x + (piece.width - size.width) / 2,
            within.x,
            within.x + within.width - size.width
        ),
        y: clamp(top, within.y, within.y + within.height - size.height)
    }
}

// What an offer comes to for the house: its price and the way there, less the steps a chain's
// milestones bring it nearer.
export function offerSum(offer: Offer): number {
    return offer.price + offer.distance - offer.nearer
}

// A quote's sum set as type, in the units of its card: the amounts in the larger size, the
// signs between them in the smaller, each part centered on its x.
export type QuotePart = { text: string; x: number; size: number }
export type QuoteLine = { parts: QuotePart[]; width: number }

const QUOTE_TYPE = { pad: 5.5, amount: 13, sign: 11, letter: 6.6, signWidth: 9 }

export function quoteLine(price: string, distance: number, nearer: number, sum: string): QuoteLine {
    const words = [
        price,
        '+',
        String(distance),
        ...(nearer > 0 ? ['−', String(nearer)] : []),
        '=',
        sum
    ]
    const parts: QuotePart[] = []
    let x = QUOTE_TYPE.pad
    words.forEach((text, index) => {
        const sign = index % 2 === 1
        const width = sign ? QUOTE_TYPE.signWidth : text.length * QUOTE_TYPE.letter
        parts.push({ text, x: x + width / 2, size: sign ? QUOTE_TYPE.sign : QUOTE_TYPE.amount })
        x += width
    })
    return { parts, width: x + QUOTE_TYPE.pad }
}

const MENU_LABELS: Record<Menu, string> = {
    [Menu.Sushi]: 'sushi',
    [Menu.Asked]: 'as asked',
    [Menu.Noodles]: 'noodles'
}

// What an offer would hand the house, named only where the offers differ in it: a house looks
// at that before the price.
export function offerMenu(offer: Offer, offers: readonly Offer[]): string | undefined {
    if (offers.every((other) => offerPreference(other) === offerPreference(offer))) return undefined
    return `${MENU_LABELS[offer.menu]}${offer.kimchi ? ' + kimchi' : ''}`
}

// An equal sum is won by a movie star, then by the waitresses at work, then by the order of play.
export function tieNote(offers: readonly Offer[]): string | undefined {
    const [winner, ...others] = offers
    if (!winner) return undefined
    const tied = others.filter(
        (other) =>
            offerPreference(other) === offerPreference(winner) &&
            offerSum(other) === offerSum(winner)
    )
    if (tied.length === 0) return undefined
    const billing = winner.billing
    if (billing !== undefined && tied.every((other) => (other.billing ?? Infinity) > billing)) {
        return 'movie star'
    }
    const most = Math.max(...tied.map((other) => other.waitresses))
    return most < winner.waitresses ? `waitresses ${winner.waitresses}–${most}` : 'plays first'
}

// Why the house ate where it did, for a house more than one chain could serve.
export function decidedBy(offers: readonly Offer[]): string | undefined {
    const [winner, ...others] = offers
    if (!winner || others.length === 0) return undefined
    const rivals = others.filter((other) => offerPreference(other) === offerPreference(winner))
    if (rivals.length === 0) {
        if (winner.kimchi)
            return 'Kimchi won it: a house prefers a chain that serves kimchi with its order.'
        return winner.menu === Menu.Sushi
            ? 'Sushi won it: a house with a garden prefers sushi.'
            : 'It alone had what the house asked for.'
    }
    const tie = tieNote(offers)
    if (tie === undefined) return 'The lowest price + distance won.'
    const how =
        tie === 'plays first'
            ? 'by playing first'
            : tie === 'movie star'
              ? 'by its movie star'
              : `on ${tie}`
    return `Tied on price + distance, won ${how}.`
}

export type Counted = { good: Good; count: number }

function counted(goods: Goods, kinds: readonly Good[]): Counted[] {
    return kinds.filter((good) => goods[good] > 0).map((good) => ({ good, count: goods[good] }))
}

export function wantedGoods(demand: Goods): Counted[] {
    return counted(demand, GOODS)
}

// What the house was handed, which sushi, noodles and kimchi make differ from what it asked for.
export function servedGoods(sale: Sale): Counted[] {
    return counted(sale.served, STOCK_GOODS)
}

export function menuNote(sale: Sale): string | undefined {
    const [seller] = sale.offers
    if (sale.playerId === undefined || !seller) return undefined
    const kimchi = seller.kimchi ? ', with kimchi' : ''
    switch (seller.menu) {
        case Menu.Sushi:
            return `It took sushi over what it asked for${kimchi}`
        case Menu.Noodles:
            return `It settled for noodles${kimchi}`
        default:
            return seller.kimchi ? 'Kimchi came with it' : undefined
    }
}

// What multiplies the price of every item, and why.
export type PriceFactor = { times: number; why: string }

export function saleFactor(sale: Pick<Sale, 'garden' | 'park'>): PriceFactor | undefined {
    const times = priceFactor(sale.garden, sale.park)
    if (times === 1) return undefined
    return {
        times,
        why: sale.garden && sale.park ? 'garden + park' : sale.garden ? 'garden' : 'park'
    }
}

export type SaleSum = {
    items: number
    // For one item, before a garden or a park multiplies it.
    price: number
    factor?: PriceFactor
    bonuses: { good: Good; count: number; each: number }[]
    fries: number
}

export function saleSum(sale: Sale): SaleSum | undefined {
    const [seller] = sale.offers
    if (sale.playerId === undefined || seller === undefined) return undefined
    const items = goodsTotal(sale.served)
    const bonuses = wantedGoods(sale.demand)
        .filter((want) => sale.bonus[want.good] > 0)
        .map((want) => ({ ...want, each: sale.bonus[want.good] }))
    const factor = saleFactor(sale)
    if (items === 1 && !factor && bonuses.length === 0 && sale.fries === 0) return undefined
    return {
        items,
        price: seller.price,
        ...(factor ? { factor } : {}),
        bonuses,
        fries: sale.fries
    }
}

// The badge a house or the rural area goes by in a list.
export function houseTag(house: number): string {
    return house === RURAL_AREA ? 'Rural' : houseLabel(house)
}
