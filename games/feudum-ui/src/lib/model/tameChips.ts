import type { Point, RectangleDimensions } from '@tabletop/common'
import { MonsterIds } from '@tabletop/feudum'
import { GuildBox } from '$lib/utils/boardGeometry.js'

/** On the upright board: the chip's foot covers the picture's head. */
const HeadOver = 11
const PictureSpan = 21
const FootEdge = 6
const SideEdge = 3
/** In px. */
const ChipsApart = 4
/** In px: a finger tells them apart. */
const ColumnApart = 8

export interface TamePicture extends Point {
    readonly slot: number
}

/** On the upright board, in its units. */
export interface TamePlace {
    readonly chip: Point
    readonly cross: Point
}

export interface TameStand {
    readonly chip: RectangleDimensions
    readonly cross: { readonly radius: number; readonly gap: number }
    /** Board units for one px on screen. */
    readonly pixel: number
    readonly at: 'heads' | 'foot' | 'beside' | 'line'
}

/** R-4.6.3 A chip keeps its place when the other goes, so no press lands on what moved under it. */
export function tamePlaces(
    pictures: readonly TamePicture[],
    { chip, cross, pixel, at }: TameStand
): readonly TamePlace[] {
    const out = cross.radius + cross.gap
    if (at === 'beside') {
        const x = -chip.width / 2 - ChipsApart * pixel
        const step = chip.height + ColumnApart * pixel
        const last = Math.max(...pictures.map(({ y }) => y)) - PictureSpan
        return pictures.map(({ slot }) => {
            const y = last - (MonsterIds.length - 1 - slot) * step
            return { chip: { x, y }, cross: { x: x - chip.width / 2 - out, y } }
        })
    }
    const foot = GuildBox.width - FootEdge - chip.height / 2
    if (at === 'line') {
        const step = chip.width + out + cross.radius + ColumnApart * pixel
        return pictures.map(({ slot }) => {
            const x = GuildBox.height / 2 + (slot - (MonsterIds.length - 1) / 2) * step
            return { chip: { x, y: foot }, cross: { x: x - chip.width / 2 - out, y: foot } }
        })
    }
    const least = chip.width / 2 + SideEdge
    return pictures.reduce<readonly TamePlace[]>((placed, picture) => {
        const before = placed.at(-1)
        const x = Math.max(
            picture.x,
            before ? before.chip.x + chip.width + ChipsApart * pixel : least
        )
        const y = at === 'foot' ? foot : picture.y - HeadOver - chip.height / 2
        return [...placed, { chip: { x, y }, cross: { x, y: y - chip.height / 2 - out } }]
    }, [])
}
