import { assertExists, type Point } from '@tabletop/common'
import {
    cellsOf,
    type CellId,
    type Craftsman,
    type Offer,
    type Table
} from '@tabletop/great-zimbabwe'
import { squareCentre } from './geometry.js'

export const ROUTE_EASE = 22
export const ROUTE_LANE = 10

export type RouteLines = {
    carried: Point[][]
    drawn: Point[][]
    sources: CellId[]
}

function legLine(
    table: Table,
    from: readonly CellId[],
    to: readonly CellId[],
    stopAtMonuments: boolean
): Point[] {
    const path = table.transport.legPath(from, to, table.range, stopAtMonuments)
    assertExists(path, `A ritual's goods travel from ${from.join(' ')} to ${to.join(' ')}`)
    return path.map(squareCentre)
}

function hubbedLine(
    table: Table,
    from: readonly CellId[],
    hubs: readonly CellId[],
    to: readonly CellId[]
): Point[] {
    const stops = [from, ...hubs.map((hub) => [hub]), to]
    return stops
        .slice(1)
        .flatMap((stop, index) =>
            legLine(table, stops[index], stop, true).slice(index === 0 ? 0 : 1)
        )
}

export function routeLines(
    table: Table,
    monumentCell: CellId,
    offers: readonly Pick<Offer, 'good' | 'delivery'>[],
    craftsmanOf: (craftsmanId: string) => Craftsman
): RouteLines {
    const lines: RouteLines = { carried: [], drawn: [], sources: [] }
    for (const { good, delivery } of offers) {
        const maker = cellsOf(craftsmanOf(good.craftsmanId))
        lines.carried.push(hubbedLine(table, [monumentCell], delivery.hubs, maker))
        for (const cell of [good.resourceCell, good.secondResourceCell]) {
            if (cell === undefined) continue
            lines.drawn.push(legLine(table, maker, [cell], false))
            lines.sources.push(cell)
        }
        if (!good.input) continue
        const primary = cellsOf(craftsmanOf(good.input.craftsmanId))
        lines.carried.push(hubbedLine(table, maker, delivery.inputHubs, primary))
        lines.drawn.push(legLine(table, primary, [good.input.resourceCell], false))
        lines.sources.push(good.input.resourceCell)
    }
    return lines
}

export type RoutePaths = {
    carried: string[]
    drawn: string[]
}

// The ochre lines are drawn over the bone ones, so a bone line sharing a step with one moves aside.
export function routePaths(lines: readonly RouteLines[]): RoutePaths {
    const carried = lines.flatMap((each) => each.carried)
    const carriedSteps = new Set(carried.flatMap(undirectedStepKeys))
    return {
        carried: carried.map((line) => easedPath(line, ROUTE_EASE)),
        drawn: lines
            .flatMap((each) => each.drawn)
            .map((line) =>
                undirectedStepKeys(line).some((step) => carriedSteps.has(step))
                    ? shiftedLeft(line, ROUTE_LANE)
                    : line
            )
            .map((line) => easedPath(line, ROUTE_EASE))
    }
}

export function undirectedStepKeys(line: readonly Point[]): string[] {
    return line.slice(1).map((point, index) => {
        const before = line[index]
        return [`${before.x},${before.y}`, `${point.x},${point.y}`].sort().join(' ')
    })
}

export function shiftedLeft(line: readonly Point[], distance: number): Point[] {
    const directions = line.slice(1).map((point, index) => {
        const before = line[index]
        const length = Math.hypot(point.x - before.x, point.y - before.y)
        return { x: (point.x - before.x) / length, y: (point.y - before.y) / length }
    })
    const shifted = (point: Point, direction: Point): Point => ({
        x: point.x + direction.y * distance,
        y: point.y - direction.x * distance
    })
    const corners = line.slice(1, -1).map((point, index) => {
        const into = directions[index]
        const out = directions[index + 1]
        const turnCosine = into.x * out.x + into.y * out.y
        const miter = distance / (1 + turnCosine)
        return { x: point.x + (into.y + out.y) * miter, y: point.y - (into.x + out.x) * miter }
    })
    return [
        shifted(line[0], directions[0]),
        ...corners,
        shifted(line[line.length - 1], directions[directions.length - 1])
    ]
}

export function easedPath(points: readonly Point[], radius: number): string {
    return points
        .map((point, index) => {
            const before = points[index - 1]
            const after = points[index + 1]
            if (!before) return `M${point.x} ${point.y}`
            if (!after) return `L${point.x} ${point.y}`
            const inward = Math.hypot(point.x - before.x, point.y - before.y)
            const outward = Math.hypot(after.x - point.x, after.y - point.y)
            const ease = Math.min(radius, inward / 2, outward / 2)
            if (ease === 0) return ''
            const enter = {
                x: point.x - ((point.x - before.x) / inward) * ease,
                y: point.y - ((point.y - before.y) / inward) * ease
            }
            const leave = {
                x: point.x + ((after.x - point.x) / outward) * ease,
                y: point.y + ((after.y - point.y) / outward) * ease
            }
            return `L${enter.x} ${enter.y}Q${point.x} ${point.y} ${leave.x} ${leave.y}`
        })
        .join('')
}
