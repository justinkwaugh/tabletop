import {
    type Good,
    goodsShort,
    type HydratedFeudumGameState,
    priceOfGoods,
    type PlayMandateOffer,
    type TileId,
    type WritId
} from '@tabletop/feudum'
import type { CostPiece } from './costTab.js'
import { coverNeeds, shortGoods, type CoveredPayment } from './tileCover.js'
import type { CardBox } from './writHalves.js'

/** R-4.4.2 */
export interface MatHalf {
    readonly key: string
    readonly box: CardBox
    readonly side: 'left' | 'right'
    /** R-4.3.3 */
    readonly costs: readonly CostPiece[]
    readonly gives: readonly CostPiece[]
    readonly label: string
    readonly picked: boolean
    /** R-4.4-H1 The tiles that glow would pay for it. */
    readonly awaited?: true
    /** R-4.4-H1 Absent where neither the seat's goods nor its tiles can pay it. */
    readonly press?: () => void
}

export interface RaisedWrit {
    readonly writId: WritId
    readonly label: string
    readonly halves: readonly MatHalf[]
    /** R-4.4.4 */
    readonly under?: () => void
    readonly lower: () => void
}

/** R-4.4.2 Its alternative, or its guild and the vessel it takes. */
export function halfKey({
    alternative,
    rewardGuild,
    vessel
}: Pick<PlayMandateOffer, 'alternative' | 'rewardGuild' | 'vessel'>): string {
    return [alternative ?? rewardGuild, vessel].filter((part) => part !== undefined).join(':')
}

export interface MatWrit {
    readonly writId: WritId
    readonly label: string
    readonly raised: boolean
    readonly press?: () => void
    /** R-4.4.4 */
    readonly discard?: () => void
}

export interface MatView {
    readonly playerId: string
    readonly writs: readonly MatWrit[]
    readonly raised?: RaisedWrit
    /** R-4.4-H5 */
    readonly whose?: string
}

/** R-4.4.2 */
export function rewardPieces(reward: PlayMandateOffer['reward']): readonly CostPiece[] {
    switch (reward.kind) {
        case 'shillings':
            return [{ kind: 'shilling', count: reward.amount }]
        case 'vessel':
            return [{ kind: 'vessel', vessel: reward.vessel, count: 1 }]
        case 'goods':
            return [{ kind: 'goods', count: reward.amount }]
        case 'influence':
            return [{ kind: 'marker', count: reward.amount }]
        case 'seal':
            return [{ kind: 'seal', count: reward.amount }]
        case 'bead':
            return [{ kind: 'bead', count: reward.amount }]
        case 'attack':
            return []
    }
}

/** R-4.4-H1 */
export function mandatePayment(
    state: HydratedFeudumGameState,
    playerId: string,
    { turnedIn }: Pick<PlayMandateOffer, 'turnedIn'>,
    cover: readonly TileId[] = []
): CoveredPayment {
    return { needs: coverNeeds(goodsShort(state, playerId, priceOfGoods(turnedIn))), cover }
}

/** R-4.4-H1 One refused with its goods covered is refused for what no tile brings. */
export function halfTilesPay<Offer extends Pick<PlayMandateOffer, 'wildTileNeeded' | 'refused'>>(
    halves: readonly Offer[],
    picked: Offer | undefined
): Offer | undefined {
    const payable = halves.filter(({ wildTileNeeded, refused }) => wildTileNeeded && !refused)
    if (picked) {
        return payable.includes(picked) ? picked : undefined
    }
    return payable.length === 1 ? payable[0] : undefined
}

/** R-4.4.2, R-4.3.3 */
export function turnedInPieces(
    turnedIn: readonly Good[],
    payment: CoveredPayment
): readonly CostPiece[] {
    const short = shortGoods(payment)
    const kinds = [...new Set(turnedIn)]
    return kinds.map((good) => {
        const count = turnedIn.filter((one) => one === good).length
        return short.includes(good)
            ? { kind: 'good', good, count, short: true }
            : { kind: 'good', good, count }
    })
}
