import {
    BuildingType,
    buildingOffsets,
    footprint,
    type Offset,
    type QuarterTurn,
    type StorageSize
} from '@tabletop/antiquity'
import { insetLoop, loopsPath, traceLoops, type Edge } from '$lib/geometry/loops.js'

// The side of a city square in drawing units.
export const SQUARE = 100

export type PieceKind = { type: BuildingType; size?: StorageSize }
export type PieceLook = PieceKind & { turn: QuarterTurn }

export function pieceSize(piece: PieceLook): { width: number; height: number } {
    return footprint(piece, piece.turn)
}

export function pieceCells(piece: PieceLook): Offset[] {
    return buildingOffsets(piece, piece.turn)
}

function outerEdges(cells: readonly Offset[]): Edge[] {
    const filled = new Set(cells.map(({ x, y }) => `${x},${y}`))
    return cells.flatMap(({ x, y }) => {
        const corner = (dx: number, dy: number) => ({ x: (x + dx) * SQUARE, y: (y + dy) * SQUARE })
        const sides: [string, Edge][] = [
            [`${x},${y - 1}`, { from: corner(0, 0), to: corner(1, 0) }],
            [`${x + 1},${y}`, { from: corner(1, 0), to: corner(1, 1) }],
            [`${x},${y + 1}`, { from: corner(1, 1), to: corner(0, 1) }],
            [`${x - 1},${y}`, { from: corner(0, 1), to: corner(0, 0) }]
        ]
        return sides.flatMap(([neighbor, edge]) => (filled.has(neighbor) ? [] : [edge]))
    })
}

export function outlineOf(cells: readonly Offset[], inset: number): string {
    return loopsPath(traceLoops(outerEdges(cells)).map((loop) => insetLoop(loop, inset)))
}

const SAME_EVERY_WAY: ReadonlySet<BuildingType> = new Set([
    BuildingType.House,
    BuildingType.Fountain,
    BuildingType.Market,
    BuildingType.University,
    BuildingType.Stables,
    BuildingType.Dump
])

const SAME_UPSIDE_DOWN: ReadonlySet<BuildingType> = new Set([
    BuildingType.Explorer,
    BuildingType.Hospital,
    BuildingType.ForcedLabour,
    BuildingType.Storage
])

export function differentTurns(type: BuildingType): readonly QuarterTurn[] {
    if (SAME_EVERY_WAY.has(type)) return [0]
    return SAME_UPSIDE_DOWN.has(type) ? [0, 1] : [0, 1, 2, 3]
}

export function storageTiles({
    width,
    height
}: {
    width: number
    height: number
}): (Offset & { upright: boolean })[] {
    const upright = width % 2 !== 0
    const [across, down] = upright ? [1, 2] : [2, 1]
    return Array.from({ length: (width * height) / 2 }, (_unused, index) => ({
        x: (index % (width / across)) * across,
        y: Math.floor(index / (width / across)) * down,
        upright
    }))
}
