import type { Point } from '@tabletop/common'
import { campaignTile } from '../components/campaigns.js'
import { ORTHOGONAL, sameCell } from '../components/map.js'
import { OFFRAMPS } from '../components/setup.js'
import type { Board } from './board.js'
import { Axis, type Flight, type HydratedFoodChainGameState } from './gameState.js'

export function offrampsLeft(state: HydratedFoodChainGameState): number {
    return OFFRAMPS - state.offramps.length
}

// The squares just off the map that an airplane of that width stands beside: the first square
// off the edge it flies in over, in each of its rows or columns.
export function airplaneBerth(board: Board, flight: Flight, width: number): Point[] {
    const under = (line: number) => line >= flight.start && line < flight.start + width
    const rows = flight.axis === Axis.Row
    const step = flight.fromEnd ? 1 : -1
    const outermost = new Map<number, number>()
    for (const cell of board.cells()) {
        const [line, far] = rows ? [cell.y, cell.x] : [cell.x, cell.y]
        if (!under(line)) continue
        const known = outermost.get(line)
        if (known === undefined || (far - known) * step > 0) outermost.set(line, far)
    }
    return [...outermost].map(([line, far]) =>
        rows ? { x: far + step, y: line } : { x: line, y: far + step }
    )
}

function airplaneBerths(state: HydratedFoodChainGameState, board: Board): Point[] {
    return state.campaigns.flatMap((campaign) =>
        campaign.flight
            ? airplaneBerth(board, campaign.flight, campaignTile(campaign.tile).width)
            : []
    )
}

const OFFRAMP_LENGTH = 3

// The ways an offramp tile, three squares in a row, can lie against the map: along an edge, or
// standing out from it end on (the designer on the forum, 2022).
function offrampShapes(board: Board): Point[][] {
    const reach = Array.from({ length: OFFRAMP_LENGTH }, (_, index) => index)
    const shapes: Point[][] = []
    const offMap = (cell: Point) => !board.contains(cell)
    for (const edge of board.cells()) {
        for (const out of ORTHOGONAL) {
            const first = { x: edge.x + out.x, y: edge.y + out.y }
            if (!offMap(first)) continue
            const standing = reach.map((step) => ({
                x: first.x + out.x * step,
                y: first.y + out.y * step
            }))
            if (standing.every(offMap)) shapes.push(standing)
            // Lying along the edge, every square of the tile has the map beside it.
            const along = { x: Math.abs(out.y), y: Math.abs(out.x) }
            const lying = reach.map((step) => ({
                x: first.x + along.x * step,
                y: first.y + along.y * step
            }))
            const flush = lying.every(
                (cell) => offMap(cell) && board.contains({ x: cell.x - out.x, y: cell.y - out.y })
            )
            if (flush) shapes.push(lying)
        }
    }
    return shapes
}

function sameShape(a: readonly Point[], b: readonly Point[]): boolean {
    return a.length === b.length && a.every((cell) => b.some((other) => sameCell(cell, other)))
}

// A highway offramp lies just off the map, against a road that runs off its edge, and not where
// an airplane stands.
export function offrampProblem(
    state: HydratedFoodChainGameState,
    board: Board,
    cells: readonly Point[]
): string | undefined {
    if (offrampsLeft(state) === 0) return 'No highway offramp is left'
    if (!offrampShapes(board).some((shape) => sameShape(shape, cells))) {
        return 'An offramp must lie along the edge of the map or straight out from it'
    }
    if (!cells.some((cell) => board.roadsBeside(cell).length > 0)) {
        return 'An offramp must join a road at the edge of the map'
    }
    const taken = (cell: Point) => cells.some((other) => sameCell(cell, other))
    if (state.offramps.some((offramp) => offramp.cells.some(taken)))
        return 'There is already an offramp there'
    return airplaneBerths(state, board).some(taken)
        ? 'There is already an airplane there'
        : undefined
}

export function offrampSites(state: HydratedFoodChainGameState, board: Board): Point[][] {
    return offrampShapes(board).filter((shape) => offrampProblem(state, board, shape) === undefined)
}
