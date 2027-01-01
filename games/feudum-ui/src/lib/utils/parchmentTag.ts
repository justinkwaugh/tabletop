import type { BoundingBox } from '@tabletop/common'

/** In its board's units. */
export const TagType = { font: 21, digit: 12.5, baseline: 7.5 } as const
export const TagPad = 4
/** R-4.6.2, R-4.5.4 */
export const TagPicture = { coin: 30, bead: 20 } as const
const Gap = 4
const NumberPad = 8

export type TagFrom = 'middle' | 'left' | 'right'

export interface TagShape {
    readonly count?: number
    readonly picture?: number
    readonly from?: TagFrom
}

export interface TagLayout {
    readonly box: BoundingBox
    readonly numberAt: number
}

export function tagLayout({ count, picture, from = 'middle' }: TagShape): TagLayout {
    const height = Math.max(28, (picture ?? 0) + 2 * TagPad - 4)
    const number = count === undefined ? 0 : `${count}`.length * TagType.digit + NumberPad
    const before =
        picture === undefined ? NumberPad : picture + TagPad + (count === undefined ? TagPad : Gap)
    const width = before + number
    const past = TagPad + (picture ?? 0) / 2
    const left = { middle: -width / 2, left: -past, right: past - width }[from]
    return {
        box: { x: left, y: -height / 2, width, height },
        numberAt: left + before + (number - NumberPad) / 2
    }
}
