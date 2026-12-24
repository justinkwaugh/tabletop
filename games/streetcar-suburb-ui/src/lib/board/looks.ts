import {
    HOUSE_COLORS,
    MAX_HEIGHT,
    type BoardStyle,
    type BuildingId,
    type HouseColor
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

// The town's looks and the abstract set's lie on separate sheets, so a board fetches only the set
// it shows.
export const LOOK_STYLES: readonly BoardStyle[] = ['town', 'abstract']

export function lookSheetOf(style: BoardStyle, view: LookView): string {
    return style === 'town' ? view : `abstract-${view}`
}

// A settled house, next to a building, stands in a garden with a hedge round it and a protest sign: it may no longer
// be taken.
export function houseLook(color: HouseColor, settled: boolean): string {
    return `house-${color}${settled ? '-settled' : ''}`
}

export function buildingLook(color: HouseColor, height: number): string {
    return `building-${color}-${height}`
}

// The abstract set: a disc, with the house mark cut in while it may be taken, and a stack of cubes,
// each drawn apart from its shadow.
export function discLook(color: HouseColor, marked: boolean): string {
    return `disc-${color}${marked ? '-marked' : ''}`
}

// Every disc casts the same shadow.
export const DISC_SHADOW = 'disc-shadow'

// A cube's side, as the abstract set's stacks are modelled, in space widths.
export const CUBE = 0.29

export const STACK_VARIANTS = 4

export function stackVariant(id: BuildingId): number {
    return (id * 3 + 1) % STACK_VARIANTS
}

export function stackLook(color: HouseColor, height: number, variant: number): string {
    return `stack-${color}-${height}-${variant + 1}`
}

export function stackShadowLook(color: HouseColor, height: number, variant: number): string {
    return `${stackLook(color, height, variant)}-shadow`
}

// A variant's cube at `level` alone, where it lies on the stack, for the board to drop onto it.
export function cubeLook(color: HouseColor, variant: number, level: number): string {
    return `cube-${color}-${variant + 1}-${level + 1}`
}

export function boardLook(style: BoardStyle, view: LookView): string {
    return `board-${style}-${view}`
}

export function townLooks(): string[] {
    return HOUSE_COLORS.flatMap((color) => [
        houseLook(color, false),
        houseLook(color, true),
        ...Array.from({ length: MAX_HEIGHT }, (_, k) => buildingLook(color, k + 1))
    ])
}

export function abstractLooks(): string[] {
    return [
        DISC_SHADOW,
        ...HOUSE_COLORS.flatMap((color) => [
            discLook(color, false),
            discLook(color, true),
            ...Array.from({ length: STACK_VARIANTS }, (_, variant) => [
                ...Array.from({ length: MAX_HEIGHT }, (_, k) => [
                    stackLook(color, k + 1, variant),
                    stackShadowLook(color, k + 1, variant),
                    cubeLook(color, variant, k)
                ]).flat()
            ]).flat()
        ])
    ]
}
