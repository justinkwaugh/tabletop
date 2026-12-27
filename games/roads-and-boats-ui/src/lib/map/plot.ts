import { distance, isInside, type Point } from './geometry.js'

export type Body = { readonly width: number; readonly height: number }

const STEP = 8
const OFF_LAND = 3
const OVER_WATER = 0.7
// The corners of what stands there are mostly empty.
const SOLID = 0.86
const ELBOW_ROOM = 56

// A piece of land, and how much stands in the way on every spot of it.
export class Plot {
    private readonly left: number
    private readonly top: number
    private readonly columns: number
    private readonly rows: number
    private readonly weights: Float32Array
    private sums: Float64Array | undefined

    constructor(outline: readonly Point[] | Plot, water: readonly (readonly Point[])[] = []) {
        if (outline instanceof Plot) {
            this.left = outline.left
            this.top = outline.top
            this.columns = outline.columns
            this.rows = outline.rows
            this.weights = outline.weights.slice()
            return
        }
        const xs = outline.map(({ x }) => x)
        const ys = outline.map(({ y }) => y)
        this.left = Math.min(...xs) - 4 * STEP
        this.top = Math.min(...ys) - 4 * STEP
        this.columns = Math.ceil((Math.max(...xs) - this.left) / STEP) + 4
        this.rows = Math.ceil((Math.max(...ys) - this.top) / STEP) + 4
        this.weights = Float32Array.from({ length: this.columns * this.rows }, (_, index) => {
            const at = this.middleOf(index)
            if (isInside(at, outline)) return 0
            return water.some((river) => isInside(at, river)) ? OVER_WATER : OFF_LAND
        })
    }

    private middleOf(index: number): Point {
        return {
            x: this.left + ((index % this.columns) + 0.5) * STEP,
            y: this.top + (Math.floor(index / this.columns) + 0.5) * STEP
        }
    }

    private add(weight: number, isThere: (point: Point) => boolean) {
        this.sums = undefined
        for (let index = 0; index < this.weights.length; index++) {
            if (isThere(this.middleOf(index))) this.weights[index] += weight
        }
    }

    block({ x, y }: Point, { width, height }: Body, weight: number) {
        const [across, down] = [(width * SOLID) / 2, (height * SOLID) / 2]
        this.add(weight, (at) => Math.abs(at.x - x) < across && Math.abs(at.y - y) < down)
    }

    blockLine(points: readonly Point[], width: number, weight: number) {
        this.add(weight, (at) =>
            points.some(
                (to, index) => index > 0 && distanceTo(at, points[index - 1], to) < width / 2
            )
        )
    }

    // The mean weight of all that is in the way of a body there.
    strain({ x, y }: Point, { width, height }: Body): number {
        const [across, down] = [(width * SOLID) / 2, (height * SOLID) / 2]
        return this.mean(x - across, y - down, x + across, y + down)
    }

    // As strain, with some room around it.
    crowding(at: Point, { width, height }: Body): number {
        const around = { width: width + ELBOW_ROOM, height: height + ELBOW_ROOM }
        return this.strain(at, { width, height }) + this.strain(at, around) * 0.5
    }

    best(body: Body, wish: Point): Point {
        let best = wish
        let least = Infinity
        for (let index = 0; index < this.weights.length; index++) {
            if (this.weights[index] >= OFF_LAND) continue
            const at = this.middleOf(index)
            const away = distance(at, wish) / 1100
            if (away >= least) continue
            const cost = away + this.crowding(at, body)
            if (cost < least) [best, least] = [at, cost]
        }
        return best
    }

    private mean(left: number, top: number, right: number, bottom: number): number {
        const sums = (this.sums ??= this.summed())
        const column = (x: number) =>
            Math.min(this.columns, Math.max(0, Math.round((x - this.left) / STEP)))
        const row = (y: number) =>
            Math.min(this.rows, Math.max(0, Math.round((y - this.top) / STEP)))
        const [a, b, c, d] = [column(left), row(top), column(right), row(bottom)]
        const across = this.columns + 1
        const inside =
            sums[d * across + c] -
            sums[b * across + c] -
            sums[d * across + a] +
            sums[b * across + a]
        const cells = Math.round((right - left) / STEP) * Math.round((bottom - top) / STEP)
        const beyond = cells - (c - a) * (d - b)
        return (inside + beyond * OFF_LAND) / Math.max(1, cells)
    }

    private summed(): Float64Array {
        const across = this.columns + 1
        const sums = new Float64Array(across * (this.rows + 1))
        for (let row = 0; row < this.rows; row++) {
            let line = 0
            for (let column = 0; column < this.columns; column++) {
                line += this.weights[row * this.columns + column]
                sums[(row + 1) * across + column + 1] = sums[row * across + column + 1] + line
            }
        }
        return sums
    }
}

function distanceTo(point: Point, a: Point, b: Point): number {
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const length = dx * dx + dy * dy
    const along = length === 0 ? 0 : ((point.x - a.x) * dx + (point.y - a.y) * dy) / length
    const share = Math.min(1, Math.max(0, along))
    return distance(point, { x: a.x + dx * share, y: a.y + dy * share })
}
