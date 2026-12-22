import {
    HOUSE_COLORS,
    MAX_HEIGHT,
    type BoardStyle,
    type BuildingId,
    type HouseColor,
    type HouseId
} from '@tabletop/streetcar-suburb'
import { TILT } from './view.js'

// The town's pre-rendered looks, named here for the board and for the script that draws them.
export type LookView = 'tilt' | 'top'
export const LOOK_VIEWS: readonly LookView[] = ['tilt', 'top']

// Seen from the table's edge, as the board is; seen from above, a little from the front, so a
// building's storeys still show.
export const PROJECTIONS: Record<LookView, { depth: number; rise: number }> = {
    tilt: { depth: TILT, rise: Math.sqrt(1 - TILT * TILT) },
    top: { depth: 1, rise: 0.36 }
}

export function lookViewOf(topDown: boolean): LookView {
    return topDown ? 'top' : 'tilt'
}

export const HOUSE_STYLES = 3

// Each house keeps one of the styles by its id, so the same house looks the same wherever it is.
export function houseStyle(id: HouseId): number {
    return (id * 5 + Math.floor(id / 13)) % HOUSE_STYLES
}

// A settled house, next to a building, has its hedge and tree: it may no longer be taken.
export function houseLook(color: HouseColor, style: number, settled: boolean): string {
    return `house-${color}-${style + 1}${settled ? '-settled' : ''}`
}

export function buildingLook(color: HouseColor, height: number): string {
    return `building-${color}-${height}`
}

// The abstract set: a disc, with the house mark cut in while it may be taken, and a stack of cubes.
export function discLook(color: HouseColor, marked: boolean): string {
    return `disc-${color}${marked ? '-marked' : ''}`
}

export const STACK_VARIANTS = 4

export function stackVariant(id: BuildingId): number {
    return (id * 3 + 1) % STACK_VARIANTS
}

export function stackLook(color: HouseColor, height: number, variant: number): string {
    return `stack-${color}-${height}-${variant + 1}`
}

export function boardLook(style: BoardStyle, view: LookView): string {
    return `board-${style}-${view}`
}

export function allPieceLooks(): string[] {
    return HOUSE_COLORS.flatMap((color) => [
        ...Array.from({ length: HOUSE_STYLES }, (_, style) => [
            houseLook(color, style, false),
            houseLook(color, style, true)
        ]).flat(),
        ...Array.from({ length: MAX_HEIGHT }, (_, k) => buildingLook(color, k + 1)),
        discLook(color, false),
        discLook(color, true),
        ...Array.from({ length: MAX_HEIGHT }, (_, k) =>
            Array.from({ length: STACK_VARIANTS }, (_, variant) => stackLook(color, k + 1, variant))
        ).flat()
    ])
}
