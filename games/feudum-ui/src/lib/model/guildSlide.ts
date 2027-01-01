import type { BoundingBox, Point } from '@tabletop/common'
import { GuildIds, type GuildId } from '@tabletop/feudum'
import {
    GuildAreaHeight,
    GuildAreas,
    GuildAreaWidth,
    guildBoardOn,
    MapArea,
    TableArea,
    westGuild,
    type GuildStand
} from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import { guildTarget, type BoardTarget } from './boardOffer.js'
import { middleOf, overlapOf } from './boxes.js'
import type { GlowColumn, GlowColumns, GlowSource } from './edgeGlows.js'
import type { GuildStageName } from './guildDraft.svelte.js'
import { unionOfBoxes } from './packedChips.js'
import { reeveGuildOf, reeveSpaceNamed } from './reeveSpot.js'

export const GuildsDown = 3

export interface GuildSides {
    readonly west: boolean
    readonly east: boolean
}

const BothSides: GuildSides = { west: true, east: true }
const WestSide: GuildSides = { west: true, east: false }
const EastSide: GuildSides = { west: false, east: true }

export interface SmallSide {
    readonly size: number
    /** In board units. */
    readonly down: number
}

const PrintedSide: SmallSide = { size: 1, down: 0 }

/** In board units. */
export interface GuildSlide {
    readonly west: number
    readonly east: number
    readonly small?: { readonly west: SmallSide; readonly east: SmallSide }
}

export const InPlace: GuildSlide = { west: 0, east: 0 }

const WestEdge = GuildAreas.alchemist.x
const EastEdge = GuildAreas.monk.x + GuildAreaWidth
const SideHead = GuildAreas.alchemist.y
/** From the head of a side's first board to the foot of its third, in board units. */
const SideDeep = GuildAreas.farmer.y + GuildAreaHeight - SideHead

function guildsOf(targets: readonly BoardTarget[]): GuildId[] {
    return targets.flatMap((target) => {
        const reeve = target.startsWith('reeve:') ? reeveSpaceNamed(target.slice(6)) : undefined
        const on = reeve
            ? reeveGuildOf(reeve)
            : GuildIds.find((guild) => target === guildTarget(guild))
        return on ? [on] : []
    })
}

export function sidesIn(
    stage: GuildStageName | undefined,
    lit: readonly BoardTarget[]
): GuildSides | undefined {
    if (stage) {
        return stage === 'map' ? undefined : BothSides
    }
    const guilds = guildsOf(lit)
    const west = guilds.some(westGuild)
    const east = guilds.some((guild) => !westGuild(guild))
    if (west && east) {
        return BothSides
    }
    return west ? WestSide : east ? EastSide : undefined
}

export function guildSlideOf(
    { west, east }: GuildSides,
    shown: Pick<BoundingBox, 'x' | 'width'>,
    size = 1
): GuildSlide {
    const slide = {
        west: west ? Math.max(0, shown.x - WestEdge) : 0,
        east: east ? Math.max(0, EastEdge - shown.x - shown.width) : 0
    }
    if (size === 1) {
        return slide
    }
    const small = { size, down: MapArea.y - SideHead }
    return {
        ...slide,
        small: { west: west ? small : PrintedSide, east: east ? small : PrintedSide }
    }
}

/** In board units. */
export function sizeAbreast({ west, east }: GuildSides, width: number, apart: number): number {
    const room = west && east ? (width - apart) / 2 : width
    return Math.max(0, Math.min(1, room / GuildAreaWidth))
}

export const MeetingShare = 0.6

export function sizeClearOf(
    boxes: readonly BoundingBox[],
    { x, width }: Pick<BoundingBox, 'x' | 'width'>,
    {
        most,
        least,
        apart
    }: { readonly most: number; readonly least: number; readonly apart: number }
): number {
    return boxes.reduce((size, box, index) => {
        const right = box.x + box.width
        const west = right <= x ? Infinity : box.x - apart - x
        const east = box.x >= x + width ? Infinity : x + width - apart - right
        const between = Math.min(west, east) / GuildAreaWidth
        const under = (box.y - apart - MapArea.y) / SideDeep
        const clear = Math.min(size, Math.max(under, between))
        return index === 0 || clear >= least ? clear : size
    }, most)
}

export function betweenSides(
    boxes: readonly BoundingBox[],
    { x, width }: Pick<BoundingBox, 'x' | 'width'>,
    side: number
): number {
    for (let count = boxes.length; count > 0; count -= 1) {
        const all = unionOfBoxes(boxes.slice(0, count))
        const least = all.x + all.width - width + side
        const most = all.x - side
        if (least <= most) {
            return Math.max(least, Math.min(x, most))
        }
    }
    const [first] = boxes
    return first ? first.x + first.width / 2 - width / 2 : x
}

export function outOfSight(
    boxes: readonly BoundingBox[],
    { x, y, width, height }: BoundingBox,
    slide: GuildSlide
): GlowSource[] {
    const boards = GuildIds.map((guild) =>
        guildBoardOn(TableArea, guild, guildStandOf(slide, guild))
    )
    return boxes.flatMap((box): GlowSource[] => {
        const past = box.x < x || box.x + box.width > x + width
        const cut = box.y < y || box.y + box.height > y + height
        if (past || boards.some((board) => overlapOf(board, box) > 0)) {
            const isWest = box.x + box.width / 2 < x + width / 2
            return [{ ...box, past: isWest ? 'left' : 'right' }]
        }
        return cut ? [{ ...box, drawn: box }] : []
    })
}

/** In board units. */
const NoSlide = 8

export function slidTo(
    boxes: readonly BoundingBox[],
    held: number,
    from: Point,
    to: Point
): number {
    const middles = boxes.map(middleOf)
    const at = middles[held]
    const way = { x: to.x - from.x, y: to.y - from.y }
    if (!at || Math.hypot(way.x, way.y) < NoSlide) {
        return held
    }
    const far = (one: Point) => Math.hypot(one.x - to.x, one.y - to.y)
    const [nearest] = middles
        .map((middle, index) => ({ middle, index }))
        .filter(({ middle }) => (middle.x - at.x) * way.x + (middle.y - at.y) * way.y > 0)
        .toSorted((a, b) => far(a.middle) - far(b.middle))
    return nearest?.index ?? held
}

/** In the view's own px. */
export function columnsOf(
    slide: GuildSlide,
    { x, y, width, scale }: Pick<TableView, 'x' | 'y' | 'width' | 'scale'>
): GlowColumns {
    const column = (west: boolean): GlowColumn => {
        const boards = GuildIds.filter((guild) => westGuild(guild) === west).map((guild) =>
            guildBoardOn(TableArea, guild, guildStandOf(slide, guild))
        )
        const side = unionOfBoxes(boards)
        const wide = west ? side.x + side.width - x : x + width - side.x
        return { wide: Math.max(0, wide * scale), foot: (side.y + side.height - y) * scale }
    }
    const [left, right] = [column(true), column(false)]
    return { ...(left.wide > 0 ? { left } : {}), ...(right.wide > 0 ? { right } : {}) }
}

/** In board units. */
export function smallSizeOf(height: number): number {
    return Math.max(0, Math.min(1, height / SideDeep))
}

export function smallSlideOf(
    { west, east }: GuildSides,
    shown: Pick<BoundingBox, 'x' | 'y' | 'width'>,
    size: number
): GuildSlide {
    const small = { size, down: shown.y - SideHead }
    return {
        west: west ? shown.x - WestEdge : 0,
        east: east ? EastEdge - shown.x - shown.width : 0,
        small: { west: west ? small : PrintedSide, east: east ? small : PrintedSide }
    }
}

/** In board units at the boards' own scale. */
export function sidesFit({ west, east }: GuildSides, width: number): boolean {
    return width >= (west && east ? 2 : 1) * GuildAreaWidth
}

const sizesOf = ({ small }: GuildSlide) => small ?? { west: PrintedSide, east: PrintedSide }

const sameSide = (a: SmallSide, b: SmallSide) => a.size === b.size && a.down === b.down

export function sideSlid(slide: GuildSlide, side: keyof GuildSides): boolean {
    return slide[side] > 0 || !sameSide(sizesOf(slide)[side], PrintedSide)
}

export function sameSlide(a: GuildSlide, b: GuildSlide): boolean {
    const [one, other] = [sizesOf(a), sizesOf(b)]
    return (
        a.west === b.west &&
        a.east === b.east &&
        sameSide(one.west, other.west) &&
        sameSide(one.east, other.east)
    )
}

export function slideBetween(from: GuildSlide, to: GuildSlide, part: number): GuildSlide {
    const between = (a: number, b: number) => a + (b - a) * part
    const [first, last] = [sizesOf(from), sizesOf(to)]
    const smaller = (a: SmallSide, b: SmallSide) =>
        b.size < a.size ? Math.min(1, 2 * part) : Math.max(0, 2 * part - 1)
    const side = (a: SmallSide, b: SmallSide): SmallSide => ({
        size: a.size + (b.size - a.size) * smaller(a, b),
        down: a.down + (b.down - a.down) * smaller(a, b)
    })
    return {
        west: between(from.west, to.west),
        east: between(from.east, to.east),
        ...(from.small || to.small
            ? { small: { west: side(first.west, last.west), east: side(first.east, last.east) } }
            : {})
    }
}

export function guildStandOf(slide: GuildSlide, guild: GuildId): GuildStand {
    const west = westGuild(guild)
    const { size, down } = sizesOf(slide)[west ? 'west' : 'east']
    const edge = west ? WestEdge : EastEdge
    const shift = west ? slide.west : -slide.east
    return { x: edge + shift - size * edge, y: SideHead + down - size * SideHead, size }
}
