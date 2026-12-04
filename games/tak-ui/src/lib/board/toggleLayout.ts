import type { Point } from '@tabletop/common'
import type { Frame } from './geometry.js'

// The view toggles stand in the bottom-right corner of the board's surface: four by two, one row
// of eight, or two columns of four. Where none of them clears the board as it fits, the surface
// keeps room below or to the right of the board for them, as little as clears it, and the board
// shrinks to fit beside them.
export type ToggleLayout = 'corner' | 'row' | 'column'

export type TogglePlace = {
    layout: ToggleLayout
    columns: number
    padBottom: number
    padRight: number
}

// The space the board fits in, before any room kept for the toggles. Full screen centres the
// board up and down; otherwise it stands at the top.
export type Surface = { width: number; height: number; centred: boolean }

const TOGGLES = 8
const CHIP = { width: 36, height: 30 }
const GAP = 6
const INSET = { right: 12, bottom: 8 }
// The zoom controls in the bottom-left corner.
const ZOOM_WIDTH = 108
// The least room between the toggles and the board or its labels.
const CLEAR = 4
const STEP = 2

// In order of preference, where two let the board be as large.
const SHAPES: { layout: ToggleLayout; columns: number; pad: 'bottom' | 'right' }[] = [
    { layout: 'corner', columns: 4, pad: 'bottom' },
    { layout: 'row', columns: 8, pad: 'bottom' },
    { layout: 'column', columns: 2, pad: 'right' }
]

export type Rect = { x: number; y: number; width: number; height: number }

// Where the toggles stand on the surface, in so many columns.
export function toggleBlock(surface: Surface, columns: number): Rect {
    const rows = Math.ceil(TOGGLES / columns)
    const width = columns * CHIP.width + (columns - 1) * GAP
    const height = rows * CHIP.height + (rows - 1) * GAP
    return {
        x: surface.width - INSET.right - width,
        y: surface.height - INSET.bottom - height,
        width,
        height
    }
}

export function placeToggles(
    surface: Surface,
    frame: Frame,
    outline: readonly Point[],
    maxFit: number
): TogglePlace {
    let best: { place: TogglePlace; scale: number } | undefined
    for (const shape of SHAPES) {
        const block = toggleBlock(surface, shape.columns)
        if (block.x < ZOOM_WIDTH + GAP || block.y < 0) continue
        const clear = {
            x: block.x - CLEAR,
            y: block.y - CLEAR,
            width: block.width + 2 * CLEAR,
            height: block.height + 2 * CLEAR
        }
        const most = shape.pad === 'bottom' ? surface.height - clear.y : surface.width - clear.x
        for (let pad = 0; ; pad = Math.min(pad + STEP, most)) {
            const padBottom = shape.pad === 'bottom' ? pad : 0
            const padRight = shape.pad === 'right' ? pad : 0
            const shown = fitted(surface, frame, outline, maxFit, padBottom, padRight)
            if (pad >= most || !overlaps(shown.outline, clear)) {
                if (best === undefined || shown.scale > best.scale + 1e-6) {
                    const place = {
                        layout: shape.layout,
                        columns: shape.columns,
                        padBottom,
                        padRight
                    }
                    best = { place, scale: shown.scale }
                }
                break
            }
        }
    }
    return best?.place ?? { layout: 'corner', columns: 4, padBottom: 0, padRight: 0 }
}

// The board's outline on the surface as the scaling wrapper fits it into what the room for the
// toggles leaves: as large as fits, up to `maxFit`, centred across.
export function fitted(
    surface: Surface,
    frame: Frame,
    outline: readonly Point[],
    maxFit: number,
    padBottom: number,
    padRight: number
): { scale: number; outline: Point[] } {
    const width = Math.max(1, surface.width - padRight)
    const height = Math.max(1, surface.height - padBottom)
    const scale = Math.min(width / frame.width, height / frame.height, maxFit)
    const left = Math.max(0, (width - frame.width * scale) / 2)
    const top = surface.centred ? Math.max(0, (height - frame.height * scale) / 2) : 0
    return {
        scale,
        outline: outline.map((point) => ({
            x: left + (point.x - frame.x) * scale,
            y: top + (point.y - frame.y) * scale
        }))
    }
}

// Whether a convex outline, in order round it, overlaps a rectangle: unless some edge of either
// separates them.
export function overlaps(outline: readonly Point[], rect: Rect): boolean {
    const corners = [
        { x: rect.x, y: rect.y },
        { x: rect.x + rect.width, y: rect.y },
        { x: rect.x + rect.width, y: rect.y + rect.height },
        { x: rect.x, y: rect.y + rect.height }
    ]
    const axes = [
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        ...outline.map((point, index) => {
            const next = outline[(index + 1) % outline.length]
            return { x: next.y - point.y, y: point.x - next.x }
        })
    ]
    return axes.every((axis) => {
        const a = span(outline, axis)
        const b = span(corners, axis)
        return a.max > b.min && b.max > a.min
    })
}

function span(points: readonly Point[], axis: Point): { min: number; max: number } {
    let min = Infinity
    let max = -Infinity
    for (const point of points) {
        const along = point.x * axis.x + point.y * axis.y
        min = Math.min(min, along)
        max = Math.max(max, along)
    }
    return { min, max }
}
