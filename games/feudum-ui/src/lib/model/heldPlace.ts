import { TableArea } from '$lib/utils/boardGeometry.js'
import type { TableView } from '$lib/utils/tableView.js'
import type { BoundingBox, Point, RectangleDimensions } from '@tabletop/common'
import type { BoardView, ScrollEnd, ScrollRoom, ViewOptions } from './boardFocusSetting.js'
import type { BoardTarget } from './boardOffer.js'
import type { GlowColumn, GlowColumns, GlowSource } from './edgeGlows.js'
import type { GuildSides } from './guildSlide.js'
import type { MapWindow } from './heldMap.js'
import type { ViewRoom } from './packedChips.js'
import type { PayStand } from './payPlace.js'
import type { PickFrame } from './pickFrame.js'
import { HalfPixel, type PopupRoom } from './popupPlacement.js'

export const ScaleMatch = 0.002

export interface AskedPlace {
    readonly framed: PickFrame | undefined
    readonly popupAnchor: BoardTarget | undefined
    readonly popupStands: PopupRoom['stands'] | undefined
    readonly flying: boolean
    readonly charterRead: boolean
    readonly veiled: boolean
    readonly looksBack: boolean
    readonly viewer: string | undefined
    readonly sides: GuildSides | undefined
    readonly scroll: ScrollRoom | undefined
    readonly strip: number
    readonly pay: readonly PayStand[]
    readonly feed: readonly PayStand[]
    readonly ringed: RingedView | undefined
    readonly view: BoardView | undefined
    readonly turn: number | undefined
}

export interface RingedView {
    readonly boxes: readonly BoundingBox[]
    readonly size: RectangleDimensions
    readonly rest: number
}

export interface RestsFor {
    readonly position: number | undefined
    readonly standsFor: string
    readonly framed: boolean
}

export interface ViewEnds {
    readonly scroll: ScrollEnd
    readonly popup: 'over' | 'under'
}

export const ScrollEnds: readonly ScrollEnd[] = ['foot', 'head']

export const FirstEnds: ViewEnds = { scroll: 'foot', popup: 'over' }

export const EndsTried: readonly ViewEnds[] = [
    FirstEnds,
    { scroll: 'foot', popup: 'under' },
    { scroll: 'head', popup: 'over' },
    { scroll: 'head', popup: 'under' }
]

type PopupOver = Pick<HeldPlace, 'key' | 'size' | 'packed'>

export interface OpenPopup {
    readonly anchor: BoardTarget
    readonly from: Point
    readonly over: PopupOver | undefined
    readonly walked?: true
}

export interface HeldPlace {
    /** The middle of the view across, and its top, in board units. */
    readonly at: Point
    readonly unslid?: Point
    readonly from: Point
    readonly by: 'open' | 'turn' | 'slide'
    /** `size` in px. */
    readonly key: string | undefined
    readonly actions: number
    readonly size: RectangleDimensions
    readonly scale: number
    readonly packed: ViewRoom | undefined
    readonly popup: OpenPopup | undefined
    readonly closed: OpenPopup | undefined
}

export interface Stood {
    readonly position: number | undefined
    readonly standsFor: string
    readonly stands: TableView
    readonly resting: boolean
    readonly framed: boolean
    readonly framedKey: string | undefined
    readonly place: HeldPlace | undefined
    readonly pickFrom: UprightPick | undefined
    readonly left: LeftHere | undefined
}

export interface LeftHere {
    readonly size: RectangleDimensions
    readonly stands: TableView
    /** None where the final scores left it. */
    readonly standsFor?: string
}

export interface LookedAtWhole {
    readonly rested: boolean
}

export interface HandsPick {
    readonly key: string
    readonly from: TableView | undefined
}

export interface UprightPick extends Pick<
    HeldPlace,
    'at' | 'size' | 'packed' | 'popup' | 'closed'
> {
    readonly key: string
}

export interface ForCharter {
    readonly from: TableView
    readonly viewer: string | undefined
}

export const isIn = ({ x, y, width, height }: TableView, at: Point) =>
    at.x >= x && at.x <= x + width && at.y >= y && at.y <= y + height

export const placedWith = (
    at: Point,
    scale: number,
    animate: boolean
): [BoundingBox, ViewOptions] => [
    { x: at.x - TableArea.x - 0.5, y: at.y - TableArea.y, width: 1, height: 1 },
    { maxScale: scale, padding: { x: 0, y: 0 }, animate, align: 'top' }
]

export const isSameView = (a: TableView, b: TableView) =>
    Math.hypot(a.x - b.x, a.y - b.y) * b.scale < HalfPixel &&
    Math.abs(a.width - b.width) * b.scale < HalfPixel &&
    Math.abs(a.scale / b.scale - 1) < ScaleMatch

export const leftOf = ({ x, width }: Pick<BoundingBox, 'x' | 'width'>, view: number): number =>
    x + width / 2 - view / 2

export const isSamePlaces = (a: readonly GlowSource[], b: readonly GlowSource[]) =>
    a.length === b.length &&
    a.every(
        ({ x, y, past }, index) =>
            past === b[index].past && Math.hypot(x - b[index].x, y - b[index].y) < SamePlace
    )

export const isSameColumns = (a: GlowColumns, b: GlowColumns) => {
    const same = (one?: GlowColumn, other?: GlowColumn) =>
        Math.abs((one?.wide ?? 0) - (other?.wide ?? 0)) < 0.5 &&
        Math.abs((one?.foot ?? 0) - (other?.foot ?? 0)) < 0.5
    return same(a.left, b.left) && same(a.right, b.right)
}

/** In board units. */
export const SamePlace = 0.01

export const headOf = ({ x, y }: Point, { width }: Pick<MapWindow, 'width'>): Point => ({
    x: x + width / 2,
    y
})

export const cornerOf = ({ x, y }: Point, { width }: MapWindow): Point => ({ x: x - width / 2, y })

export interface PhoneFrame {
    readonly corner: Point
    readonly packed?: ViewRoom
    readonly scrollEnd: ScrollEnd
}
