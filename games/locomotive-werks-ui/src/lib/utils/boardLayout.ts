import { LOCOMOTIVES, type LocomotiveId } from '@tabletop/locomotive-werks'

// The board is one grid, a row per locomotive. Each row's dice sit in its order strip: the Initial
// Orders box, the Existing Orders boxes, then the Customer Base, left to right. Every strip is a
// small SVG whose view box is its own slice of one tall coordinate space, a row every ROW_HEIGHT
// units, so a die's place (and the dice animators' sums) read the same in every row. The strip is
// drawn at whatever height the row gives it and scales evenly.
export const ROW_HEIGHT = 41

export const BOX = 28
export const BOX_STEP = 32
export const DIE = 26

export const INITIAL_X = 4
export const EDGE = 44
// The flow mark between Existing Orders and the Customer Base.
export const FLOW_X = 211
export const CUSTOMER_BASE_X = 222
export const STRIP_WIDTH = 262

export function rowTop(index: number): number {
    return index * ROW_HEIGHT
}

export function rowIndex(locomotiveId: LocomotiveId): number {
    return LOCOMOTIVES.findIndex((locomotive) => locomotive.id === locomotiveId)
}

export function existingOrderBox(slot: number): number {
    return EDGE + slot * BOX_STEP
}

// Alphabetic baselines with a measured shift centre text in every browser.
export function centredBaseline(centreY: number, fontSize: number): number {
    return centreY + fontSize * 0.35
}
