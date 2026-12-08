import { LOCOMOTIVES, type LocomotiveId } from '@tabletop/locomotive-werks'

// The board is one grid, a row per locomotive. Each row's dice sit in its order strip: the Initial
// Orders box, the Existing Orders boxes, then the Customer Base. Every strip is a small SVG whose
// view box is its own slice of one tall coordinate space, a row every ROW_HEIGHT units, so a die's
// place (and the dice animators' sums) read the same in every row. The strip is drawn at whatever
// height the row gives it and scales evenly.
export const ROW_HEIGHT = 41

export const BOX = 28
export const DIE = 26

// Where a strip's boxes sit, and which part of the strip a row shows. `window(shown)` is the slice
// a row with `shown` Existing Orders boxes in view draws.
export type StripLayout = {
    initialX: number
    box: (slot: number) => number
    flowX: number
    customerBaseX: number
    width: number
    window: (shown: number) => { left: number; width: number }
}

// Desktop and tablet: Initial Orders, the Existing Orders left to right, the flow mark and the
// Customer Base, the same in every row.
export const WIDE_STRIP: StripLayout = {
    initialX: 4,
    box: (slot) => 44 + slot * 32,
    flowX: 211,
    customerBaseX: 222,
    width: 262,
    window: () => ({ left: 0, width: 262 })
}

// A phone: the first Existing Orders box sits beside the flow mark and the rest step out to the
// left, so a row's dice stay packed against its Customer Base and a row shows only as far left as
// its last die. The Initial Orders die waits in the first box, which it fills when developed.
const NARROW_FIRST = 122
const NARROW_STEP = 30
const NARROW_WIDTH = 195

function narrowBox(slot: number): number {
    return NARROW_FIRST - slot * NARROW_STEP
}

export const NARROW_STRIP: StripLayout = {
    initialX: NARROW_FIRST,
    box: narrowBox,
    flowX: 157,
    customerBaseX: 164,
    width: NARROW_WIDTH,
    window: (shown) => {
        const left = narrowBox(Math.min(5, Math.max(1, shown)) - 1) - 2
        return { left, width: NARROW_WIDTH - left }
    }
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
