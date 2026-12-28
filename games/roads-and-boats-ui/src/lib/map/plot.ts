import { isInside, type Point } from './geometry.js'

export type Body = { readonly width: number; readonly height: number }

const STEP = 8
const OFF_LAND = 3
const OVER_WATER = 0.7
const SOLID = 0.86
const ELBOW_ROOM = 56

export function coveredShare(at: Point, body: Body, by: Point, other: Body): number {
    const along = (from: number, to: number, own: number, its: number) =>
        Math.max(0, Math.min(own, (own + its) / 2 - Math.abs(from - to), its)) / own
    return (
        along(at.x, by.x, body.width * SOLID, other.width * SOLID) *
        along(at.y, by.y, body.height * SOLID, other.height * SOLID)
    )
}

function distanceTo(x: number, y: number, a: Point, b: Point): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const length = dx * dx + dy * dy
    const along = length === 0 ? 0 : ((x - a.x) * dx + (y - a.y) * dy) / length
    const share = Math.min(1, Math.max(0, along))
    return Math.hypot(x - (a.x + dx * share), y - (a.y + dy * share))
}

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
            const at = { x: this.acrossAt(index), y: this.downAt(index) }
            if (isInside(at, outline)) return 0
            return water.some((river) => isInside(at, river)) ? OVER_WATER : OFF_LAND
        })
    }

    // Where the middle of a cell lies.
    private acrossAt(index: number): number {
        return this.left + ((index % this.columns) + 0.5) * STEP
    }

    private downAt(index: number): number {
        return this.top + (Math.floor(index / this.columns) + 0.5) * STEP
    }

    // The grid has some two thousand cells, so these take plain numbers and make nothing per cell.
    private add(weight: number, isThere: (x: number, y: number) => boolean) {
        this.sums = undefined
        for (let index = 0; index < this.weights.length; index++) {
            if (isThere(this.acrossAt(index), this.downAt(index))) this.weights[index] += weight
        }
    }

    block({ x, y }: Point, { width, height }: Body, weight: number) {
        const across = (width * SOLID) / 2
        const down = (height * SOLID) / 2
        this.add(weight, (atX, atY) => Math.abs(atX - x) < across && Math.abs(atY - y) < down)
    }

    blockLine(points: readonly Point[], width: number, weight: number) {
        this.add(weight, (x, y) =>
            points.some(
                (to, index) => index > 0 && distanceTo(x, y, points[index - 1], to) < width / 2
            )
        )
    }

    strain({ x, y }: Point, { width, height }: Body): number {
        return this.strainAt(x, y, width, height)
    }

    crowding({ x, y }: Point, { width, height }: Body): number {
        return this.crowdingAt(x, y, width, height)
    }

    best({ width, height }: Body, wish: Point): Point {
        let best: number | undefined
        let least = Infinity
        for (let index = 0; index < this.weights.length; index++) {
            if (this.weights[index] >= OFF_LAND) continue
            const x = this.acrossAt(index)
            const y = this.downAt(index)
            const away = Math.hypot(x - wish.x, y - wish.y) / 1100
            if (away >= least) continue
            const cost = away + this.crowdingAt(x, y, width, height)
            if (cost >= least) continue
            best = index
            least = cost
        }
        return best === undefined ? wish : { x: this.acrossAt(best), y: this.downAt(best) }
    }

    private strainAt(x: number, y: number, width: number, height: number): number {
        const across = (width * SOLID) / 2
        const down = (height * SOLID) / 2
        return this.mean(x - across, y - down, x + across, y + down)
    }

    private crowdingAt(x: number, y: number, width: number, height: number): number {
        const around = this.strainAt(x, y, width + ELBOW_ROOM, height + ELBOW_ROOM)
        return this.strainAt(x, y, width, height) + around * 0.5
    }

    private columnOf(x: number): number {
        return Math.min(this.columns, Math.max(0, Math.round((x - this.left) / STEP)))
    }

    private rowOf(y: number): number {
        return Math.min(this.rows, Math.max(0, Math.round((y - this.top) / STEP)))
    }

    private mean(left: number, top: number, right: number, bottom: number): number {
        const sums = (this.sums ??= this.summed())
        const a = this.columnOf(left)
        const b = this.rowOf(top)
        const c = this.columnOf(right)
        const d = this.rowOf(bottom)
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
