import { LOCOMOTIVES, type LocomotiveId } from '@tabletop/locomotive-werks'

// The board is one grid, a row per locomotive. Each row's dice sit in its order strip: the Initial
// Orders box, the Existing Orders boxes, then the Customer Base. Every strip is a small SVG whose
// view box is its own slice of one tall coordinate space, a row every ROW_HEIGHT units, so a die's
// place (and the dice animators' sums) read the same in every row. The strip is drawn at whatever
// height the row gives it and scales evenly.
export const ROW_HEIGHT = 41

export const BOX = 28
export const DIE = 26

// Where a strip's boxes sit. `height` is how many units of the strip a row's view shows, centred
// on the row's middle; `line(slot, count)` lifts or drops an Existing Orders die off that middle
// when the row holds `count` of them; `baseDie` is the size the Customer Base pile is drawn.
export type StripLayout = {
    initialX: number
    box: (slot: number) => number
    line: (slot: number, count: number) => number
    flowX: number
    customerBaseX: number
    width: number
    height: number
    baseDie: number
}

// Desktop and tablet: Initial Orders, the Existing Orders left to right, the flow mark and the
// Customer Base, the same in every row and all on its middle line.
export const WIDE_STRIP: StripLayout = {
    initialX: 4,
    box: (slot) => 44 + slot * 32,
    line: () => 0,
    flowX: 211,
    customerBaseX: 222,
    width: 262,
    height: ROW_HEIGHT,
    baseDie: DIE
}

// A phone: each Existing Orders die keeps a standard place, three to a line, left to right; a
// fourth and fifth start a second line under the first. Then the flow mark and the Customer Base
// as one pile. The view shows more units than a row, so drawn 41 px tall an order die is 18 px
// and the pile 20 px. The Initial Orders die waits in the first place, which it fills when
// developed.
const NARROW_PLACE = 29
const NARROW_LINE = 15

export const NARROW_STRIP: StripLayout = {
    initialX: 0,
    box: (slot) => (slot % 3) * NARROW_PLACE,
    line: (slot, count) => (count <= 3 ? 0 : slot < 3 ? -NARROW_LINE : NARROW_LINE),
    flowX: 92,
    customerBaseX: 99,
    width: 128,
    height: (ROW_HEIGHT * NARROW_PLACE) / 20,
    baseDie: NARROW_PLACE
}

export function stripLayout(phone: boolean): StripLayout {
    return phone ? NARROW_STRIP : WIDE_STRIP
}

// The strip in use. The dice animators read these at the moment they plan a move; the table sets
// the strip for its width before the board draws.
let strip = WIDE_STRIP
export let INITIAL_X = strip.initialX
export let FLOW_X = strip.flowX
export let CUSTOMER_BASE_X = strip.customerBaseX
export let STRIP_WIDTH = strip.width

export function useStripLayout(next: StripLayout) {
    strip = next
    INITIAL_X = next.initialX
    FLOW_X = next.flowX
    CUSTOMER_BASE_X = next.customerBaseX
    STRIP_WIDTH = next.width
}

export function existingOrderBox(slot: number): number {
    return strip.box(slot)
}

// How far an Existing Orders die sits off its row's middle, where the Customer Base pile sits,
// while the row holds `count` of them.
export function existingOrderLine(slot: number, count: number): number {
    return strip.line(slot, count)
}

export function rowTop(index: number): number {
    return index * ROW_HEIGHT
}

export function rowIndex(locomotiveId: LocomotiveId): number {
    return LOCOMOTIVES.findIndex((locomotive) => locomotive.id === locomotiveId)
}

// Alphabetic baselines with a measured shift centre text in every browser.
export function centredBaseline(centreY: number, fontSize: number): number {
    return centreY + fontSize * 0.35
}
