import {
    MARKET_SIZE,
    QUADRANT_SIZE,
    SEGMENT_STARTS,
    cellsOf,
    segmentOf,
    type Cell,
    type QuadrantId,
    type Rect
} from '@tabletop/horseless-carriage'

// Units of the board to a niche. y counts from the bottom.
export const PITCH = 64
const INSET = 3
/** The side of what is drawn in a niche. */
export const NICHE = PITCH - 2 * INSET
export const FIELD = MARKET_SIZE * PITCH
/** The bar that names the spec along an edge. */
export const BAR = 38
const GAP = 6
const EDGE = 9
/** The piece on the corner of a window stands over the edge of the field. */
const TOP = 18
/** Where the field of niches begins. */
export const ORIGIN = { x: EDGE - 6 + BAR + GAP, y: TOP }

export const BOARD = {
    width: ORIGIN.x + FIELD + EDGE,
    height: ORIGIN.y + FIELD + GAP + BAR + 3
}
export const BARS = {
    bottom: { x: ORIGIN.x, y: ORIGIN.y + FIELD + GAP, width: FIELD, height: BAR },
    left: { x: ORIGIN.x - GAP - BAR, y: ORIGIN.y, width: BAR, height: FIELD }
}

export function nicheCorner({ x, y }: Cell): { x: number; y: number } {
    return {
        x: ORIGIN.x + x * PITCH + INSET,
        y: ORIGIN.y + (MARKET_SIZE - 1 - y) * PITCH + INSET
    }
}

/** The box round a stretch of niches, as far as it lies on the market. */
export function nicheBox(rect: Rect, margin = 0) {
    const [left, bottom] = [rect.x, rect.y].map((edge) => Math.max(0, edge))
    const right = Math.min(MARKET_SIZE, rect.x + rect.width)
    const top = Math.min(MARKET_SIZE, rect.y + rect.height)
    return {
        x: ORIGIN.x + left * PITCH - margin,
        y: ORIGIN.y + (MARKET_SIZE - top) * PITCH - margin,
        width: (right - left) * PITCH + 2 * margin,
        height: (top - bottom) * PITCH + 2 * margin
    }
}

export function quadrantRect(quadrant: QuadrantId): Rect {
    return {
        x: ((quadrant - 1) % 2) * QUADRANT_SIZE,
        y: Math.floor((quadrant - 1) / 2) * QUADRANT_SIZE,
        width: QUADRANT_SIZE,
        height: QUADRANT_SIZE
    }
}

export const NICHES: readonly Cell[] = cellsOf({
    x: 0,
    y: 0,
    width: MARKET_SIZE,
    height: MARKET_SIZE
})

/** The steps between two price segments. */
export const SEGMENT_EDGES: readonly string[] = SEGMENT_STARTS.slice(1).map((_start, index) => {
    const segment = index + 1
    return NICHES.filter(({ x, y }) => segmentOf(x, y) === segment)
        .flatMap(({ x, y }) => {
            const left = ORIGIN.x + x * PITCH
            const bottom = ORIGIN.y + (MARKET_SIZE - y) * PITCH
            return [
                x > 0 && segmentOf(x - 1, y) < segment
                    ? `M${left} ${bottom - PITCH}V${bottom}`
                    : '',
                y > 0 && segmentOf(x, y - 1) < segment ? `M${left} ${bottom}H${left + PITCH}` : ''
            ]
        })
        .join('')
})
