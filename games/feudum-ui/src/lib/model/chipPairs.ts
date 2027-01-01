import type { BoundingBox, Point } from '@tabletop/common'
import type { BoardChip } from './boardOffer.js'
import { chipLayout } from './chipLayout.js'
import { DeclineGap, DeclineRadius, sizeOf, type ChipSize } from './chipSize.js'

/**
 * In chip units: from halfway across the gap to its chip, so it never takes a press meant for the
 * chip.
 */
export const DeclinePress = {
    before: DeclineRadius + DeclineGap / 2,
    after: DeclineRadius + 16
} satisfies { before: number; after: number }
/** In chip units. */
export const ChoiceGap = 10

export function declineAt(chip: BoardChip): number {
    return chipLayout(chip).width / 2 + (DeclineGap + DeclineRadius) * sizeOf(chip).unit
}

export function twoWayAt(left: BoardChip, right: BoardChip): readonly [number, number] {
    const leftWidth = chipLayout(left).width
    const rightWidth = chipLayout(right).width
    const gap = ChoiceGap * sizeOf(left).unit
    const start = -(leftWidth + gap + rightWidth) / 2
    return [start + leftWidth / 2, start + leftWidth + gap + rightWidth / 2]
}

export function chipBox(chip: BoardChip, at: Point): BoundingBox {
    const { width, height } = chipLayout(chip)
    return { x: at.x - width / 2, y: at.y - height / 2, width, height }
}

export function crossBox({ unit }: Pick<ChipSize, 'unit'>, at: Point): BoundingBox {
    const radius = DeclineRadius * unit
    return { x: at.x - radius, y: at.y - radius, width: radius * 2, height: radius * 2 }
}

export function crossPressBox(
    size: Pick<ChipSize, 'unit' | 'press'>,
    at: Point,
    side: 1 | -1
): BoundingBox {
    const before = DeclinePress.before * size.unit
    const after = DeclinePress.after * size.unit
    return {
        x: at.x - (side > 0 ? before : after),
        y: at.y - size.press,
        width: before + after,
        height: 2 * size.press
    }
}
