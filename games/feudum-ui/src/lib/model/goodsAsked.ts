import type { RectangleDimensions } from '@tabletop/common'

/** R-4.3.3 */
export interface GoodsAsked {
    readonly feeds: number
    readonly others: number
}

/** In px. */
export const GoodsGap = 4
/** In px. */
export const GoodsLine = 9

export const goodsIn = ({ feeds, others }: GoodsAsked): number => feeds + others

/** `press` in px. */
export function goodsSize(
    { feeds, others }: GoodsAsked,
    press: number,
    across?: number
): RectangleDimensions {
    const along = (count: number) => Math.max(0, count * (press + GoodsGap) - GoodsGap)
    const line = feeds > 0 && others > 0 ? GoodsLine : 0
    if (across === undefined) {
        return { width: along(feeds) + line + along(others), height: press }
    }
    const high = (count: number) => along(Math.ceil(count / across))
    return {
        width: along(Math.min(Math.max(feeds, others), across)),
        height: high(feeds) + line + high(others)
    }
}
