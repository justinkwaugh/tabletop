import { CornerRowBand, CornerRowWidth } from './viewEdges.js'
import { zoomRowBandOf } from './restScale.js'
import type { PhoneHold } from './phoneLayout.svelte.js'

/** In px. */
export interface PurseRoom {
    readonly count: number
    readonly hold?: PhoneHold
    readonly width: number
    /** Px for each board unit with the table at rest. */
    readonly restScale: number
}

export interface PursePlace {
    readonly first: number
    readonly small: boolean
    readonly bottom: number
    readonly left: number
}

/** In px. */
const Chips = {
    large: { width: 140, gap: 14, foot: 14 },
    small: { width: 102, gap: 6, foot: 6 }
} as const
const OverTheFoot = 8
const RowOnAPhone = 3

/** R-6.2 */
export function pursePlace({ count, hold, width, restScale }: PurseRoom): PursePlace {
    const halves = Math.ceil(count / 2)
    if (hold !== 'upright') {
        const small = hold !== undefined
        const chip = small ? Chips.small : Chips.large
        const across = (each: number) => each * (chip.width + chip.gap)
        const one = small && count > RowOnAPhone ? [] : [count]
        const first = [...one, halves].find((each) => CornerRowWidth + across(each) <= width)
        if (first !== undefined) {
            const inTheMiddle = !small && (width - across(first)) / 2 >= CornerRowWidth
            return { first, small, bottom: chip.foot, left: inTheMiddle ? 0 : CornerRowWidth }
        }
    }
    const over = hold === 'upright' ? zoomRowBandOf(hold) * restScale : CornerRowBand
    return {
        first: count > RowOnAPhone ? halves : count,
        small: true,
        bottom: over + OverTheFoot,
        left: 0
    }
}
