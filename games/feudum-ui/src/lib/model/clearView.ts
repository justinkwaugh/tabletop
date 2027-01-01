import type { Point } from '@tabletop/common'
import type { TableView } from '$lib/utils/tableView.js'

export interface StandsIn {
    readonly clear: boolean
    readonly hidden: number
    readonly cost: number
    readonly finer?: boolean
}

export interface ToBeat {
    readonly cost: number
    /** As much ties, and the shorter slide has a tie. */
    readonly most?: number
    readonly hidden: number
}

/** In px. */
const Farthest = 120
const Step = 30
const FineStep = 6
const Passable = 1

const shiftsBy = (step: number) =>
    Array.from(
        { length: 2 * (Farthest / step) + 1 },
        (_, index) => (index - Farthest / step) * step
    )
const Shifts = shiftsBy(Step)
const FineShifts = shiftsBy(FineStep)

export interface ClearCorner extends StandsIn {
    readonly at: Point
}

export function clearCorner(
    standsIn: (view: TableView, toBeat?: ToBeat) => StandsIn,
    corner: Point,
    window: Pick<TableView, 'width' | 'height' | 'scale'>,
    onTable: (corner: Point) => Point,
    most = Infinity
): ClearCorner {
    const { width, height, scale } = window
    const read = (at: Point, toBeat?: ToBeat) => ({
        at,
        ...standsIn({ ...at, width, height, scale }, toBeat)
    })
    const first = read(corner)
    if (first.clear) {
        return first
    }
    const far = ({ x, y }: Point) => Math.hypot(x - corner.x, y - corner.y)
    const tried = new Set([`${corner.x} ${corner.y}`])
    /** The table's edge brings many slides to one corner. */
    const untried = (corners: readonly Point[]) =>
        corners
            .toSorted((one, other) => far(one) - far(other))
            .filter(({ x, y }) => {
                const key = `${x} ${y}`
                const isNew = !tried.has(key)
                tried.add(key)
                return isNew
            })
    const corners = Shifts.flatMap((x) =>
        Shifts.map((y) => onTable({ x: corner.x + x / scale, y: corner.y + y / scale }))
    )
    let best = first
    for (const at of untried(corners)) {
        const next = read(at, { cost: best.cost, hidden: first.hidden })
        if (next.clear && next.hidden <= first.hidden) {
            return next
        }
        if (next.cost < best.cost) {
            best = next
        }
    }
    if (!best.finer || best.cost <= Passable) {
        return best
    }
    const nearer = FineShifts.map((x) => onTable({ x: corner.x + x / scale, y: best.at.y }))
    for (const at of untried(nearer)) {
        // None of these is taken for being clear, only for costing less.
        const next = read(at, { cost: best.cost, most, hidden: -1 })
        if (next.cost < best.cost) {
            best = next
        }
    }
    return best
}
