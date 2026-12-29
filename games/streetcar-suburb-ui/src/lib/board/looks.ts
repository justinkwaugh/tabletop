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

// A house that may be taken is only planned: a sign in its colour stands on its lot.
export function signLook(color: HouseColor): string {
    return `sign-${color}`
}

// As it is pulled up, the sign apart from its shadow, which is the same for every colour.
export type SignPart = 'standing' | 'bare' | 'shadow'
export const SIGN_SHADOW = 'sign-shadow'

export function bareSignLook(color: HouseColor): string {
    return `sign-${color}-bare`
}

// Dust, where a sign comes out of the ground or a building is set down.
export const PUFFS = 3

export function puffLook(puff: number): string {
    return `puff-${puff % PUFFS}`
}

// A settled house, next to a building, is built: it may no longer be taken. The rest show only as
// it is built: its timber frame, the frame walled in, the roof, and the finished house and its shadow, each
// alone.
export type HousePart = 'settled' | 'frame' | 'walls' | 'roof' | 'bare' | 'shadow'
export const HOUSE_PARTS: readonly HousePart[] = [
    'settled',
    'frame',
    'walls',
    'roof',
    'bare',
    'shadow'
]

export function houseLook(color: HouseColor, part: HousePart): string {
    return `house-${color}-${part}`
}

// A tower, drawn apart from its shadow, which grows with it as it goes up; the towers of a height all
// cast the same one.
export function buildingLook(color: HouseColor, height: number): string {
    return `building-${color}-${height}`
}

export function buildingShadowLook(height: number): string {
    return `building-shadow-${height}`
}

// What a tower is built of: the shop on the ground, a storey of flats for each floor over it, the
// roof, and the beds of its garden. The flats lie as the first floor's, the roof and beds as on a
// tower of one storey; the board lifts them from there.
export function storeyLook(color: HouseColor, level: number): string {
    return `storey-${color}-${Math.min(level, 1)}`
}

export function roofLook(color: HouseColor): string {
    return `roof-${color}`
}

export function bedLook(color: HouseColor, index: number): string {
    return `bed-${color}-${index}`
}

// What rides a new stretch of line, at each heading a ride turns through: 0 to the right, turning
// anticlockwise on the plan. Streets run at every fourth from 30°; a cyclist turning from one to the
// next holds the pedals still.
export const HEADINGS = 24
export const PEDAL_STEPS = 4

export function headingAngle(heading: number): number {
    return (heading * 2 * Math.PI) / HEADINGS
}

export function headingOf(angle: number): number {
    const nearest = Math.round((angle * HEADINGS) / (2 * Math.PI))
    return ((nearest % HEADINGS) + HEADINGS) % HEADINGS
}

export function pedalSteps(heading: number): number {
    return heading % 4 === 2 ? PEDAL_STEPS : 1
}

export function streetcarLook(heading: number): string {
    return `streetcar-${heading}`
}

export function cyclistLook(heading: number, step: number): string {
    return `cyclist-${heading}-${step % pedalSteps(heading)}`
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

// Three cubes in a pyramid (`pyramid.ts`): its first cube, its two on the ground and all three; the
// shadow of each, the same for every colour; and, for the board to put them up, the third cube alone
// and the second at each tilt it topples through.
export const PYRAMID_VARIANTS = 2
export const TOPPLE_TILTS = [0, 13, 26, 39, 52, 65, 78].map((degrees) => (degrees * Math.PI) / 180)
export const PYRAMID_LEANS = Array.from({ length: PYRAMID_VARIANTS }, (_, variant) => variant)
export type PyramidCount = 1 | 2 | 3
export const PYRAMID_COUNTS: readonly PyramidCount[] = [1, 2, 3]

export function pyramidVariant(id: BuildingId): number {
    return id % PYRAMID_VARIANTS
}

export function pyramidLook(color: HouseColor, variant: number, count: PyramidCount): string {
    return `pyramid-${color}-${variant + 1}-${count}`
}

export function pyramidShadowLook(variant: number, count: PyramidCount): string {
    return `pyramid-shadow-${variant + 1}-${count}`
}

export function pyramidTopLook(color: HouseColor, variant: number): string {
    return `pyramid-${color}-${variant + 1}-top`
}

export function pyramidToppleLook(color: HouseColor, step: number): string {
    return `pyramid-${color}-topple-${step}`
}

export function boardLook(style: BoardStyle, view: LookView): string {
    return `board-${style}-${view}`
}

export function townLooks(): string[] {
    const headings = Array.from({ length: HEADINGS }, (_, heading) => heading)
    return [
        ...headings.map(streetcarLook),
        ...headings.flatMap((heading) =>
            Array.from({ length: pedalSteps(heading) }, (_, step) => cyclistLook(heading, step))
        ),
        ...Array.from({ length: PUFFS }, (_, puff) => puffLook(puff)),
        SIGN_SHADOW,
        ...Array.from({ length: MAX_HEIGHT }, (_, k) => buildingShadowLook(k + 1)),
        ...HOUSE_COLORS.flatMap((color) => [
            signLook(color),
            bareSignLook(color),
            ...[0, 1].map((level) => storeyLook(color, level)),
            roofLook(color),
            ...Array.from({ length: MAX_HEIGHT }, (_, index) => bedLook(color, index)),
            ...HOUSE_PARTS.map((part) => houseLook(color, part)),
            ...Array.from({ length: MAX_HEIGHT }, (_, k) => buildingLook(color, k + 1))
        ])
    ]
}

export function abstractLooks(): string[] {
    return [
        DISC_SHADOW,
        ...PYRAMID_LEANS.flatMap((variant) =>
            PYRAMID_COUNTS.map((count) => pyramidShadowLook(variant, count))
        ),
        ...HOUSE_COLORS.flatMap((color) => [
            discLook(color, false),
            discLook(color, true),
            ...PYRAMID_LEANS.flatMap((variant) => [
                ...PYRAMID_COUNTS.map((count) => pyramidLook(color, variant, count)),
                pyramidTopLook(color, variant)
            ]),
            ...TOPPLE_TILTS.map((_, step) => pyramidToppleLook(color, step)),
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
