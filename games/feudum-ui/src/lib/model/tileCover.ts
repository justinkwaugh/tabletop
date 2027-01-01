import {
    Goods,
    type Good,
    type GoodCounts,
    type TileId,
    type WildTileSpend
} from '@tabletop/feudum'
import { tileName } from './tileName.js'

/** R-4.4-H1 Each takes one tile. */
export function coverNeeds(short: Readonly<GoodCounts>): readonly Good[] {
    return Goods.flatMap((good) => Array.from({ length: short[good] }, () => good))
}

/** R-4.4-H1 */
export function coverAfterPress(
    picked: readonly TileId[],
    tileId: TileId,
    needs: readonly Good[]
): readonly TileId[] | undefined {
    if (picked.includes(tileId)) {
        return picked.filter((id) => id !== tileId)
    }
    return picked.length < needs.length ? [...picked, tileId] : undefined
}

/** R-4.4-H1 */
export interface CoveredPayment {
    readonly needs: readonly Good[]
    readonly cover: readonly TileId[]
}

export interface TilePayment extends CoveredPayment {
    readonly stage: (cover: readonly TileId[]) => void
}

export interface TilePays {
    readonly label: string
    /** For a name that stands for more than this tile. */
    readonly does: string
    readonly brings?: Good
    /** R-4.10.1 The tile lies dark until the send. */
    readonly eaten?: boolean
    /** R-4.3.3 */
    readonly asking?: boolean
    readonly press?: () => void
}

/** R-4.4-H1 */
export function shortGoods({ needs, cover }: CoveredPayment): readonly Good[] {
    return needs.slice(cover.length)
}

export function tilePaysOf(payment: TilePayment | undefined, tileId: TileId): TilePays | undefined {
    if (!payment) {
        return undefined
    }
    const { needs, cover, stage } = payment
    const after = coverAfterPress(cover, tileId, needs)
    const paidAt = cover.indexOf(tileId)
    const good = needs.at(paidAt < 0 ? cover.length : paidAt)
    const does = `pays 1 ${good}`
    return after && good
        ? {
              label: `${tileName(tileId)} tile ${does}`,
              does,
              ...(paidAt < 0 ? {} : { brings: good }),
              press: () => stage(after)
          }
        : undefined
}

/** R-4.4-H1 */
export function coverSpends(picked: readonly TileId[], needs: readonly Good[]): WildTileSpend[] {
    return picked.slice(0, needs.length).map((tileId, index) => ({ tileId, good: needs[index] }))
}
