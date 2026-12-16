import { GOODS, type Good, type Goods, type Offer, type Sale } from '@tabletop/food-chain-magnate'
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

// An equal sum is won by the waitresses at work, then by the order of play.
export function tieNote(offers: readonly Offer[]): string | undefined {
    const [winner, ...others] = offers
    const sum = (one: Offer) => one.price + one.distance
    const tied = others.filter((other) => sum(other) === sum(winner))
    if (tied.length === 0) return undefined
    const most = Math.max(...tied.map((other) => other.waitresses))
    return most < winner.waitresses ? `waitresses ${winner.waitresses}–${most}` : 'plays first'
}

export function wantedGoods(demand: Goods): { good: Good; count: number }[] {
    return GOODS.filter((good) => demand[good] > 0).map((good) => ({ good, count: demand[good] }))
}

export type SaleSum = {
    items: number
    // For one item, before a garden doubles it.
    price: number
    garden: boolean
    bonuses: { good: Good; count: number; each: number }[]
}

export function saleSum(sale: Sale): SaleSum | undefined {
    const [seller] = sale.offers
    if (sale.playerId === undefined || seller === undefined) return undefined
    const wanted = wantedGoods(sale.demand)
    const items = wanted.reduce((sum, want) => sum + want.count, 0)
    const bonuses = wanted
        .filter((want) => sale.bonus[want.good] > 0)
        .map((want) => ({ ...want, each: sale.bonus[want.good] }))
    if (items === 1 && !sale.garden && bonuses.length === 0) return undefined
    return { items, price: seller.price, garden: sale.garden, bonuses }
}
