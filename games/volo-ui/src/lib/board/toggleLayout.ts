import type { Point } from '@tabletop/common'
import { convexHull } from './pieceOutline.js'
import { skyOutline, DISC_RADIUS, DISC_THICKNESS, type BoardView, type Frame } from './geometry.js'

// The view toggles stand in the bottom-right corner of the board's surface, across from the zoom
// controls in the bottom-left: in one row of three, two columns, or failing those one column
// of three. Where none of them clears the board as it fits, the surface keeps room below or to the
// right of the board for them, as little as clears it, and the board shrinks to fit beside them.
// Room is kept below the board in the same way for the zoom controls. As Tak's.
export type ToggleLayout = 'row' | 'pairs' | 'column'

export type TogglePlace = {
    layout: ToggleLayout
    columns: number
    padRight: number
    padBottom: number
}

// The space the board fits in, before any room kept for the toggles. Full screen centres the
// board up and down; otherwise it stands at the top.
export type Surface = { width: number; height: number; centred: boolean }

export type Rect = { x: number; y: number; width: number; height: number }

const TOGGLES = 3
const CHIP = { width: 36, height: 30 }
const GAP = 6
const INSET = { right: 12, bottom: 8 }
// The zoom controls in the bottom-left corner.
const ZOOM = { width: 108, height: 36 }
// The least room between the toggles or the zoom controls and the board or its labels.
const CLEAR = 4
const STEP = 2
const FALLBACK_GAIN = 1.02

// In order of preference, where two let the board be as large. One column is the fallback: chosen
// only where it lets the board be larger than the others by more than `FALLBACK_GAIN`.
const SHAPES: {
    layout: ToggleLayout
    columns: number
    pad: 'bottom' | 'right'
    fallback?: boolean
}[] = [
    { layout: 'row', columns: 3, pad: 'bottom' },
    { layout: 'pairs', columns: 2, pad: 'bottom' },
    { layout: 'column', columns: 1, pad: 'right', fallback: true }
]

// A coordinate label's reach either side of its centre, at the board's label size.
const LABEL_REACH = { x: 18, y: 10 }
// A piece's reach round its point: a pebble's length, a disc's height.
const PIECE_REACH = DISC_RADIUS * 1.17

// What the board draws, in board units: its sky with a piece on every outer point, and the
// coordinate labels if they show. Convex, in order round it.
export function boardOutline(view: BoardView, labels: readonly Point[]): Point[] {
    const pieces = skyOutline().flatMap((coords) => {
        const center = view.center(coords)
        const below = PIECE_REACH * view.tilt
        const above = below + view.height(DISC_THICKNESS)
        return [
            { x: center.x - PIECE_REACH, y: center.y - above },
            { x: center.x + PIECE_REACH, y: center.y - above },
            { x: center.x - PIECE_REACH, y: center.y + below },
            { x: center.x + PIECE_REACH, y: center.y + below }
        ]
    })
    const labelCorners = labels.flatMap((at) => [
        { x: at.x - LABEL_REACH.x, y: at.y - LABEL_REACH.y },
        { x: at.x + LABEL_REACH.x, y: at.y - LABEL_REACH.y },
        { x: at.x - LABEL_REACH.x, y: at.y + LABEL_REACH.y },
        { x: at.x + LABEL_REACH.x, y: at.y + LABEL_REACH.y }
    ])
    return convexHull([...pieces, ...labelCorners])
}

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

// The zoom controls on the surface.
export function zoomBlock(surface: Surface): Rect {
    return { x: 0, y: surface.height - ZOOM.height, ...ZOOM }
}

function widened(rect: Rect): Rect {
    return {
        x: rect.x - CLEAR,
        y: rect.y - CLEAR,
        width: rect.width + 2 * CLEAR,
        height: rect.height + 2 * CLEAR
    }
}

// The least of 0, `STEP`, 2 `STEP`… up to `most` for which `clears` holds, or `most`.
function least(most: number, clears: (pad: number) => boolean): number {
    for (let pad = 0; pad < most; pad += STEP) if (clears(pad)) return pad
    return most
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
        if (block.x < ZOOM.width + GAP || block.y < 0) continue
        const chips = widened(block)
        const zoom = widened(zoomBlock(surface))
        const shown = (padBottom: number, padRight: number) =>
            fitted(surface, frame, outline, maxFit, padBottom, padRight)
        const clear = (padBottom: number, padRight: number, of: Rect[]) =>
            of.every((rect) => !overlaps(shown(padBottom, padRight).outline, rect))
        // The room along the toggles' side that clears them, then below, the zoom controls too.
        const padRight =
            shape.pad === 'right'
                ? least(surface.width - chips.x, (pad) => clear(0, pad, [chips]))
                : 0
        const padBottom = least(
            surface.height - (shape.pad === 'bottom' ? Math.min(zoom.y, chips.y) : zoom.y),
            (pad) => clear(pad, padRight, shape.pad === 'bottom' ? [chips, zoom] : [zoom])
        )
        const scale = shown(padBottom, padRight).scale
        if (
            best === undefined ||
            scale > best.scale * (shape.fallback ? FALLBACK_GAIN : 1) + 1e-6
        ) {
            best = {
                place: { layout: shape.layout, columns: shape.columns, padBottom, padRight },
                scale
            }
        }
    }
    return best?.place ?? { layout: 'row', columns: 4, padBottom: 0, padRight: 0 }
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
