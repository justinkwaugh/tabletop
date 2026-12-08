import type { Point } from '@tabletop/common'

/**
 * Board samples on a square grid `step` apart, from the origin to the board's far corner. The
 * land is a mask over them; its signed distance (positive on the water) gives every coast line as
 * a contour.
 */
export type Grid = { step: number; columns: number; rows: number }

export function gridOver(width: number, height: number, step: number): Grid {
    return { step, columns: Math.floor(width / step) + 1, rows: Math.floor(height / step) + 1 }
}

/** Sets every sample inside the polygon (even-odd) in the mask. */
export function fillPolygon(grid: Grid, mask: Uint8Array, polygon: readonly Point[]) {
    const { step, columns, rows } = grid
    const ys = polygon.map((point) => point.y)
    const firstRow = Math.max(0, Math.ceil(Math.min(...ys) / step))
    const lastRow = Math.min(rows - 1, Math.floor(Math.max(...ys) / step))
    const crossings: number[] = []
    for (let row = firstRow; row <= lastRow; row++) {
        const y = row * step
        crossings.length = 0
        for (let index = 0; index < polygon.length; index++) {
            const from = polygon[index]
            const to = polygon[(index + 1) % polygon.length]
            if (from.y <= y !== to.y <= y) {
                crossings.push(from.x + ((y - from.y) / (to.y - from.y)) * (to.x - from.x))
            }
        }
        crossings.sort((a, b) => a - b)
        for (let pair = 0; pair + 1 < crossings.length; pair += 2) {
            const first = Math.max(0, Math.ceil(crossings[pair] / step))
            const last = Math.min(columns - 1, Math.floor(crossings[pair + 1] / step))
            if (first <= last) mask.fill(1, row * columns + first, row * columns + last + 1)
        }
    }
}

const FAR = 1e20

// Felzenszwalb and Huttenlocher's squared distance transform of one line, into `out`: the lower
// envelope of a parabola rooted at each sample.
function transformLine(
    line: Float64Array,
    length: number,
    hull: Int32Array,
    bounds: Float64Array,
    out: Float64Array
) {
    const crossing = (q: number, v: number) =>
        (line[q] + q * q - (line[v] + v * v)) / (2 * q - 2 * v)
    let top = 0
    hull[0] = 0
    bounds[0] = -Infinity
    bounds[1] = Infinity
    for (let q = 1; q < length; q++) {
        let s = crossing(q, hull[top])
        while (s <= bounds[top]) {
            top--
            s = crossing(q, hull[top])
        }
        top++
        hull[top] = q
        bounds[top] = s
        bounds[top + 1] = Infinity
    }
    top = 0
    for (let q = 0; q < length; q++) {
        while (bounds[top + 1] < q) top++
        const v = hull[top]
        out[q] = (q - v) ** 2 + line[v]
    }
}

/** Each sample's squared distance, in samples, to the nearest sample whose mask is `source`. */
function squaredDistances(grid: Grid, mask: Uint8Array, source: number): Float64Array {
    const { columns, rows } = grid
    const result = new Float64Array(columns * rows)
    const longest = Math.max(columns, rows)
    const line = new Float64Array(longest)
    const out = new Float64Array(longest)
    const hull = new Int32Array(longest)
    const bounds = new Float64Array(longest + 1)
    for (let column = 0; column < columns; column++) {
        for (let row = 0; row < rows; row++)
            line[row] = mask[row * columns + column] === source ? 0 : FAR
        transformLine(line, rows, hull, bounds, out)
        for (let row = 0; row < rows; row++) result[row * columns + column] = out[row]
    }
    for (let row = 0; row < rows; row++) {
        const offset = row * columns
        for (let column = 0; column < columns; column++) line[column] = result[offset + column]
        transformLine(line, columns, hull, bounds, out)
        for (let column = 0; column < columns; column++) result[offset + column] = out[column]
    }
    return result
}

/**
 * The signed distance to the land, in board units: positive on the water, negative on the land,
 * the coast midway between a land sample and a water sample.
 */
export function signedDistance(grid: Grid, land: Uint8Array): Float32Array {
    const toLand = squaredDistances(grid, land, 1)
    const toWater = squaredDistances(grid, land, 0)
    const field = new Float32Array(land.length)
    const half = grid.step / 2
    for (let index = 0; index < land.length; index++) {
        field[index] =
            land[index] === 1
                ? half - Math.sqrt(toWater[index]) * grid.step
                : Math.sqrt(toLand[index]) * grid.step - half
    }
    return field
}

/**
 * The field blurred by [1 2 1] / 4 along each axis, `passes` times. A symmetric blur keeps a field
 * that is straight across a few samples as it is, so a straight coast stays where it was, but it
 * smooths away the half-sample steps a mask leaves in its distances.
 */
export function smoothed(grid: Grid, field: Float32Array, passes: number): Float32Array {
    const { columns, rows } = grid
    let current = field
    for (let pass = 0; pass < passes; pass++) {
        const across = new Float32Array(current.length)
        for (let row = 0; row < rows; row++) {
            const offset = row * columns
            for (let column = 0; column < columns; column++) {
                const left = current[offset + Math.max(0, column - 1)]
                const right = current[offset + Math.min(columns - 1, column + 1)]
                across[offset + column] = (left + 2 * current[offset + column] + right) / 4
            }
        }
        const down = new Float32Array(current.length)
        for (let row = 0; row < rows; row++) {
            const above = Math.max(0, row - 1) * columns
            const below = Math.min(rows - 1, row + 1) * columns
            const offset = row * columns
            for (let column = 0; column < columns; column++) {
                down[offset + column] =
                    (across[above + column] +
                        2 * across[offset + column] +
                        across[below + column]) /
                    4
            }
        }
        current = down
    }
    return current
}

/**
 * The contour of `value` at `level`, by marching squares, as polylines (closed ones end where they
 * start). A saddle joins the corners above the level when the cell's middle is above it too.
 */
export function contour(grid: Grid, value: (index: number) => number, level: number): Point[][] {
    const { step, columns, rows } = grid
    // Crossings sit on sample edges: 2 × the edge's first sample, plus 1 for a vertical edge.
    const crossing = (edge: number): Point => {
        const first = edge >> 1
        const second = edge & 1 ? first + columns : first + 1
        const a = value(first)
        const t = (level - a) / (value(second) - a)
        const column = first % columns
        const row = (first - column) / columns
        return edge & 1
            ? { x: column * step, y: (row + t) * step }
            : { x: (column + t) * step, y: row * step }
    }
    const links = new Map<number, number[]>()
    const link = (from: number, to: number) => {
        for (const [a, b] of [
            [from, to],
            [to, from]
        ]) {
            const list = links.get(a)
            if (list) list.push(b)
            else links.set(a, [b])
        }
    }
    for (let row = 0; row + 1 < rows; row++) {
        for (let column = 0; column + 1 < columns; column++) {
            const a = row * columns + column
            const b = a + 1
            const d = a + columns
            const c = d + 1
            const va = value(a)
            const vb = value(b)
            const vc = value(c)
            const vd = value(d)
            const cell =
                (va > level ? 1 : 0) |
                (vb > level ? 2 : 0) |
                (vc > level ? 4 : 0) |
                (vd > level ? 8 : 0)
            if (cell === 0 || cell === 15) continue
            const top = 2 * a
            const left = 2 * a + 1
            const bottom = 2 * d
            const right = 2 * b + 1
            const middle = (va + vb + vc + vd) / 4 > level
            switch (cell) {
                case 1:
                case 14:
                    link(left, top)
                    break
                case 2:
                case 13:
                    link(top, right)
                    break
                case 3:
                case 12:
                    link(left, right)
                    break
                case 4:
                case 11:
                    link(right, bottom)
                    break
                case 6:
                case 9:
                    link(top, bottom)
                    break
                case 7:
                case 8:
                    link(left, bottom)
                    break
                case 5:
                    if (middle) {
                        link(top, right)
                        link(bottom, left)
                    } else {
                        link(left, top)
                        link(right, bottom)
                    }
                    break
                case 10:
                    if (middle) {
                        link(left, top)
                        link(right, bottom)
                    } else {
                        link(top, right)
                        link(bottom, left)
                    }
                    break
            }
        }
    }
    const lines: Point[][] = []
    const walk = (start: number) => {
        const edges = [start]
        let previous = -1
        let current = start
        for (;;) {
            const neighbours = links.get(current) ?? []
            links.delete(current)
            const next = neighbours.find(
                (edge) =>
                    edge !== previous && (links.has(edge) || (edge === start && edges.length > 2))
            )
            if (next === undefined) break
            edges.push(next)
            if (next === start) break
            previous = current
            current = next
        }
        lines.push(edges.map(crossing))
    }
    for (const [edge, neighbours] of links) if (neighbours.length === 1) walk(edge)
    while (links.size > 0) {
        const [edge] = links.keys()
        walk(edge)
    }
    return lines
}

function distanceToSegment(point: Point, from: Point, to: Point): number {
    const dx = to.x - from.x
    const dy = to.y - from.y
    const length = dx * dx + dy * dy
    const t =
        length === 0
            ? 0
            : Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / length))
    return Math.hypot(point.x - (from.x + t * dx), point.y - (from.y + t * dy))
}

/** Douglas-Peucker: the fewest points that keep the line within `tolerance`. */
export function simplify(line: readonly Point[], tolerance: number): Point[] {
    if (line.length < 3) return [...line]
    const keep = new Uint8Array(line.length)
    keep[0] = 1
    keep[line.length - 1] = 1
    const spans: [number, number][] = [[0, line.length - 1]]
    for (let span = spans.pop(); span; span = spans.pop()) {
        const [first, last] = span
        let farthest = -1
        let reach = tolerance
        for (let index = first + 1; index < last; index++) {
            const distance = distanceToSegment(line[index], line[first], line[last])
            if (distance > reach) {
                reach = distance
                farthest = index
            }
        }
        if (farthest < 0) continue
        keep[farthest] = 1
        spans.push([first, farthest], [farthest, last])
    }
    return line.filter((_, index) => keep[index] === 1)
}

/** A board length to a tenth, written as briefly as a path allows. */
export function tenths(value: number): string {
    const text = (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, '')
    return text === '-0' ? '0' : text.replace(/^(-?)0\./, '$1.')
}

function joined(values: readonly string[]): string {
    return values.reduce(
        (text, value) => (text === '' || value.startsWith('-') ? text + value : `${text} ${value}`),
        ''
    )
}

/** Polylines as one SVG path, relative after each start, every point on the tenth grid. */
export function linePath(lines: readonly (readonly Point[])[]): string {
    return lines
        .filter((line) => line.length > 1)
        .map((line) => {
            const tenth = line.map(({ x, y }) => ({ x: Math.round(x * 10), y: Math.round(y * 10) }))
            const closed =
                tenth.length > 2 && tenth[0].x === tenth.at(-1)?.x && tenth[0].y === tenth.at(-1)?.y
            const points = closed ? tenth.slice(0, -1) : tenth
            const steps = points
                .slice(1)
                .flatMap((point, index) => [
                    tenths((point.x - points[index].x) / 10),
                    tenths((point.y - points[index].y) / 10)
                ])
            return `M${joined([tenths(points[0].x / 10), tenths(points[0].y / 10)])}l${joined(steps)}${closed ? 'z' : ''}`
        })
        .join('')
}
