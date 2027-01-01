import type { RectangleDimensions } from '@tabletop/common'
import { CardBox } from '$lib/utils/cardShape.js'
import type { CardBox as PartBox } from './writHalves.js'
import type { MatHalf } from './writMat.js'

export interface RaisedSize {
    readonly raised: number
    readonly column: number
}

export const RaisedSizes: Readonly<Record<'desk' | 'slim' | 'phone' | 'alone', RaisedSize>> = {
    desk: { raised: 210, column: 128 },
    slim: { raised: 210, column: 93 },
    phone: { raised: 142, column: 93 },
    alone: { raised: 100, column: 96 }
}

/** In px. */
export interface MatSize extends RaisedSize {
    readonly writ: number
    readonly gap: number
    readonly rim: { readonly block: number; readonly inline: number }
}

export const MatSizes: Readonly<Record<'desk' | 'phone', MatSize>> = {
    desk: { writ: 76, gap: 8, raised: 150, column: 120, rim: { block: 9.5, inline: 11.5 } },
    phone: { writ: 44, gap: 4, raised: 100, column: 96, rim: { block: 6.5, inline: 7.5 } }
}

/** The least a finger needs. */
export const MatTarget = 44
export const DiscardTab = { width: 64, height: MatTarget } as const
export const DiscardRoom = DiscardTab.height + 8
export const RaisedOver = 14

export const AloneClear = 8
export function aloneTabs(room: number, zoomRow: number): 'sides' | 'column' {
    const { raised, column } = RaisedSizes.alone
    return room >= zoomRow + column * 2 + raised + DiscardRoom + AloneClear ? 'sides' : 'column'
}

function raisedTall(size: RaisedSize): number {
    return RaisedOver + DiscardRoom + writHeight(size.raised)
}

/** R-4.4.2 */
const GivesTab = 80

export function raisedOverDesk(
    { width, height }: RectangleDimensions,
    halves: readonly Pick<MatHalf, 'costs'>[]
): RaisedSize {
    const { desk, slim, phone } = RaisedSizes
    const turnsIn = halves.some(({ costs }) => costs.length > 0)
    if (height < raisedTall(desk)) {
        return phone
    }
    if (width >= desk.raised + desk.column + (turnsIn ? desk.column : GivesTab)) {
        return desk
    }
    return width >= slim.raised + slim.column * 2 ? slim : phone
}

const OpenLargest = { upright: 80, sideways: MatTarget } as const
const OpenGap = 8

export function openRow(
    count: number,
    room: number,
    hold: 'upright' | 'sideways'
): { readonly width: number; readonly gap: number } {
    const fits = Math.floor((room - OpenGap * (count - 1)) / count)
    const width = Math.max(MatTarget, Math.min(OpenLargest[hold], fits))
    const gap = Math.min(OpenGap, (room - width * count) / Math.max(1, count - 1))
    return { width, gap }
}

const TabbedLargest = { desk: 74, upright: 80, sideways: 54 } as const
const TabbedGap = { desk: 16, upright: OpenGap, sideways: OpenGap } as const
const TabUnder = 60
/** Held sideways a tab stands beside its writ, a finger wide. */
const TabBeside = MatTarget + 3

export interface TabbedRow {
    readonly width: number
    readonly gap: number
    readonly tabWidth: number
    readonly tab: 'under' | 'beside' | 'over'
}

export function tabbedRow(
    count: number,
    room: number,
    hold: keyof typeof TabbedLargest
): TabbedRow {
    const largest = TabbedLargest[hold]
    const apart = TabbedGap[hold]
    const fits = Math.floor((room - apart * (count - 1)) / count)
    const isBeside = hold === 'sideways' && fits >= largest + TabBeside
    const width = isBeside ? largest : Math.max(MatTarget, Math.min(largest, fits))
    const step = isBeside ? width + TabBeside : width
    return {
        width,
        gap: Math.max(0, Math.min(apart, (room - step * count) / Math.max(1, count - 1))),
        tabWidth: hold === 'sideways' ? MatTarget : Math.max(MatTarget, Math.min(TabUnder, width)),
        tab: hold !== 'sideways' ? 'under' : isBeside ? 'beside' : 'over'
    }
}

export const MatBorder = 1.5

export function matRim({ rim }: Pick<MatSize, 'rim'>, border = 0): string {
    return `${rim.block - border}px ${rim.inline - border}px`
}

export function writHeight(width: number): number {
    return (width * CardBox.height) / CardBox.width
}

/** In px. */
export function matHeight({ writ, rim }: Pick<MatSize, 'writ' | 'rim'>): number {
    return writHeight(writ) + 2 * rim.block
}

export interface Rect {
    readonly left: number
    readonly top: number
    readonly width: number
    readonly height: number
}

/** In px from the raised writ's own top left. */
export function partRect(box: PartBox, size: RaisedSize): Rect {
    const height = writHeight(size.raised)
    const [left, top, width, tall] = box
    return {
        left: size.column + left * size.raised,
        top: top * height,
        width: width * size.raised,
        height: tall * height
    }
}

/** R-4.4.2 */
export function sidePress(half: MatHalf, size: RaisedSize): Rect {
    const part = partRect(half.box, size)
    const height = Math.max(MatTarget, part.height)
    const top = part.top + part.height / 2 - height / 2
    return half.side === 'left'
        ? { left: 0, top, width: part.left + part.width, height }
        : { left: part.left, top, width: size.column * 2 + size.raised - part.left, height }
}

export function tabTops(halves: readonly MatHalf[], size: RaisedSize): readonly number[] {
    const middles = halves.map((half) => {
        const part = partRect(half.box, size)
        return part.top + part.height / 2
    })
    const middle = middles.reduce((all, one) => all + one, 0) / Math.max(1, middles.length)
    const step = MatTarget + 4
    const first = Math.max(0, middle - (step * halves.length - 4) / 2)
    return halves.map((_, index) => first + index * step)
}
