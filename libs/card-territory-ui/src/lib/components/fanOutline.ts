// The outline of a fan's empty places, as fanned cards would show it: each place's edges only
// where no later place, lying over it, covers them, and their joint shape to fill once.

type Point = { x: number; y: number }

export type FanCard = {
    // The card's size.
    width: number
    height: number
    // Its top above the fan's box's top, as the cards stand on the box's foot.
    top: number
    // The point below the cards they turn about, as a fraction of the card's height from its top.
    pivot: number
}

export type FanOutline = {
    // The places' joint shape: each place a closed path, filled once where they overlap.
    fill: string
    // The edges that show.
    stroke: string
}

// The corners of a place turned `turn` degrees (clockwise, as CSS turns) about the pivot.
function corners(card: FanCard, turn: number, inset = 0): Point[] {
    const cx = card.width / 2
    const cy = card.top + card.height * card.pivot
    const angle = (turn * Math.PI) / 180
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const left = inset
    const right = card.width - inset
    const top = card.top + inset
    const bottom = card.top + card.height - inset
    return [
        { x: left, y: top },
        { x: right, y: top },
        { x: right, y: bottom },
        { x: left, y: bottom }
    ].map(({ x, y }) => ({
        x: cx + (x - cx) * cos - (y - cy) * sin,
        y: cy + (x - cx) * sin + (y - cy) * cos
    }))
}

// The stretch of the segment a→b (as fractions of its length) inside a convex polygon, if any.
function inside(a: Point, b: Point, polygon: Point[]): [number, number] | undefined {
    let enter = 0
    let leave = 1
    const dx = b.x - a.x
    const dy = b.y - a.y
    // Which way round the polygon runs, so each edge's inward side is known.
    const [p0, p1, p2] = polygon
    const winding = Math.sign((p1.x - p0.x) * (p2.y - p1.y) - (p1.y - p0.y) * (p2.x - p1.x))
    for (let index = 0; index < polygon.length; index++) {
        const from = polygon[index]
        const to = polygon[(index + 1) % polygon.length]
        // The inward normal of this edge.
        const nx = -(to.y - from.y) * winding
        const ny = (to.x - from.x) * winding
        const start = nx * (a.x - from.x) + ny * (a.y - from.y)
        const rate = nx * dx + ny * dy
        if (rate === 0) {
            if (start < 0) return undefined
            continue
        }
        const t = -start / rate
        if (rate > 0) enter = Math.max(enter, t)
        else leave = Math.min(leave, t)
        if (enter >= leave) return undefined
    }
    return [enter, leave]
}

// The stretches of [0, 1] left once the covered ones are taken out.
function uncovered(covered: [number, number][]): [number, number][] {
    const shown: [number, number][] = []
    let from = 0
    for (const [start, end] of [...covered].sort((p, q) => p[0] - q[0])) {
        if (start > from) shown.push([from, start])
        from = Math.max(from, end)
    }
    if (from < 1) shown.push([from, 1])
    return shown
}

// Where the top right corner of the place at this turn is, for the count that sits on it.
export function fanCorner(card: FanCard, turn: number): Point {
    return corners(card, turn)[1]
}

const round = (value: number) => Math.round(value * 100) / 100

// The outline of the places at these turns, in the order they are laid, each over the last.
export function fanOutline(card: FanCard, turns: readonly number[]): FanOutline {
    const shapes = turns.map((turn) => corners(card, turn))
    const fill = shapes
        .map((shape) => `M${shape.map(({ x, y }) => `${round(x)} ${round(y)}`).join('L')}Z`)
        .join('')
    // Each edge is drawn half its stroke inside the place, as a border is, and stops at the
    // middle of the edge of a place over it, so the two meet cleanly.
    const edged = turns.map((turn) => corners(card, turn, 0.5))
    const strokes: string[] = []
    edged.forEach((edges, index) => {
        const over = edged.slice(index + 1)
        edges.forEach((a, corner) => {
            const b = edges[(corner + 1) % edges.length]
            const covered = over
                .map((shape) => inside(a, b, shape))
                .filter((stretch) => stretch !== undefined)
            for (const [start, end] of uncovered(covered)) {
                if (end - start < 1e-3) continue
                const x0 = a.x + (b.x - a.x) * start
                const y0 = a.y + (b.y - a.y) * start
                const x1 = a.x + (b.x - a.x) * end
                const y1 = a.y + (b.y - a.y) * end
                strokes.push(`M${round(x0)} ${round(y0)}L${round(x1)} ${round(y1)}`)
            }
        })
    })
    return { fill, stroke: strokes.join('') }
}
