// The outline of a flat cloud: the one each player card's counts sit on, and the action panel.
type Point = [number, number]

// Three low billows across the top, wider and taller to the left, with a shallow tuft bridging
// most of the notches between them.
const BILLOWS = 3
const LEFT_BIAS = 1.6
const WIDTH_VARY = 0.3
const DEPTH = 0.17
const LEFT_LIFT = 1.25
const SEAT = 2
// How far the inner end of a billow leans into its notch, as a share of its width, so the notches
// open a little rather than pinching to a point.
const LEAN = 0.1
const TUFT_CHANCE = 0.85
const TUFT_WIDTH: Range = [0.3, 0.45]
const TUFT_DEPTH: Range = [0.12, 0.2]
// How far above the body's top edge a tuft bridges its notch.
const TUFT_RAISE = 6
// The sides and the bottom: lazy curves this long and this deep. The sides bulge out past `left`
// and `right` by the depth.
const SIDE_SPAN = 55
export const SIDE_BULGE = 4
const CORNER = 14

type Range = readonly [number, number]

const f = (n: number) => n.toFixed(1)

// An arc from `from` to `to` bulging `bulge` out to the left of the direction of travel, which
// is outward as the outline runs clockwise.
function arc(from: Point, to: Point, bulge: number): string {
    const chord = Math.hypot(to[0] - from[0], to[1] - from[1])
    const radius = (chord * chord) / (8 * bulge) + bulge / 2
    return `A ${f(radius)} ${f(radius)} 0 0 1 ${f(to[0])} ${f(to[1])}`
}

// Half of a flat ellipse `height` above the higher end, its peak `skew` of the way along. An end
// that does not lean meets the line below it straight on, so it never stands out past it.
function billow(
    from: Point,
    to: Point,
    height: number,
    skew: number,
    leanIn: number,
    leanOut: number
): string {
    const k = 0.5523
    const width = to[0] - from[0]
    const peak: Point = [from[0] + width * skew, Math.min(from[1], to[1]) - height]
    const c1: Point = [from[0] + width * leanIn, from[1] - k * (from[1] - peak[1])]
    const c2: Point = [peak[0] - k * (peak[0] - from[0]), peak[1]]
    const c3: Point = [peak[0] + k * (to[0] - peak[0]), peak[1]]
    const c4: Point = [to[0] - width * leanOut, to[1] - k * (to[1] - peak[1])]
    return (
        `C ${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(peak[0])} ${f(peak[1])} ` +
        `C ${f(c3[0])} ${f(c3[1])} ${f(c4[0])} ${f(c4[1])} ${f(to[0])} ${f(to[1])}`
    )
}

// Lazy arcs along a straight run, each about `span` long.
function lazy(from: Point, to: Point, span: number): string[] {
    const length = Math.hypot(to[0] - from[0], to[1] - from[1])
    const count = Math.max(1, Math.round(length / span))
    const parts: string[] = []
    let at = from
    for (let i = 1; i <= count; i++) {
        const next: Point = [
            from[0] + ((to[0] - from[0]) * i) / count,
            from[1] + ((to[1] - from[1]) * i) / count
        ]
        parts.push(arc(at, next, SIDE_BULGE))
        at = next
    }
    return parts
}

// A fixed sequence per card, so each card keeps its own cloud from render to render.
function wobble(seed: number): () => number {
    let value = seed * 7919 + 101
    return () => {
        value = (value * 1103515245 + 12345) % 2147483648
        return value / 2147483648
    }
}

// The outline, clockwise from the top of the left side: billows and tufts across the top, the
// first and last meeting the sides upright, then lazy curves down the sides and along the bottom.
// The body's top edge is at `top`; the billows stand above it.
export function cloudOutline(
    left: number,
    right: number,
    top: number,
    bottom: number,
    seed: number,
    shape: { billows?: number; tallest?: number } = {}
): string {
    const billows = shape.billows ?? BILLOWS
    const tallest = shape.tallest ?? Infinity
    const random = wobble(seed + 1)
    const between = ([low, high]: Range) => low + random() * (high - low)
    const width = right - left
    const start: Point = [left, top + 3]
    const parts = [`M ${start[0]} ${start[1]}`]

    const pieces: { tuft: boolean; width: number; along: number }[] = []
    for (let i = 0; i < billows; i++) {
        const along = i / (billows - 1)
        const lean = LEFT_BIAS + (1 - LEFT_BIAS) * along
        pieces.push({ tuft: false, width: lean * (1 + WIDTH_VARY * (random() * 2 - 1)), along })
        if (i < billows - 1 && random() < TUFT_CHANCE) {
            pieces.push({ tuft: true, width: lean * between(TUFT_WIDTH), along })
        }
    }
    const total = pieces.reduce((sum, piece) => sum + piece.width, 0)

    let at = start
    pieces.forEach((piece, i) => {
        const step = (piece.width / total) * width
        const last = i === pieces.length - 1
        const bridging = piece.tuft || pieces[i + 1]?.tuft === true
        const next: Point = last
            ? [right, top + 3]
            : bridging
              ? [at[0] + step, top - TUFT_RAISE * (0.85 + random() * 0.3)]
              : [at[0] + step, top + (random() * 2 - 1) * SEAT]
        if (piece.tuft) {
            parts.push(arc(at, next, Math.max(1.5, step * between(TUFT_DEPTH))))
        } else {
            const tall = LEFT_LIFT + (1 - LEFT_LIFT) * piece.along
            const height = Math.min(
                tallest,
                Math.max(3, step * DEPTH * tall * (0.8 + random() * 0.4))
            )
            const skew = 0.5 + (random() * 2 - 1) * 0.12
            parts.push(billow(at, next, height, skew, i === 0 ? 0 : LEAN, last ? 0 : LEAN))
        }
        at = next
    })

    parts.push(...lazy(at, [right, bottom - CORNER], SIDE_SPAN))
    parts.push(`A ${CORNER} ${CORNER} 0 0 1 ${right - CORNER} ${bottom}`)
    parts.push(...lazy([right - CORNER, bottom], [left + CORNER, bottom], SIDE_SPAN * 1.4))
    parts.push(`A ${CORNER} ${CORNER} 0 0 1 ${left} ${bottom - CORNER}`)
    parts.push(...lazy([left, bottom - CORNER], start, SIDE_SPAN))
    return parts.join(' ') + ' Z'
}
