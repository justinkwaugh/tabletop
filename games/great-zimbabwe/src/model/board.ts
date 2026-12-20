import { assertExists, type Point } from '@tabletop/common'
import { CRAFTSMEN, type CraftsmanType } from '../components/craftsmen.js'
import {
    NEIGHBOUR_STEPS,
    ORTHOGONAL_STEPS,
    TILE_SIZE,
    cellId,
    cellPoint,
    tileSquare,
    type CellId,
    type PrintedSquare,
    type Resource
} from '../components/map.js'
import type { Craftsman, PlacedTile, ZimbabweGameState } from './gameState.js'

export type Square = Point & PrintedSquare & { cell: CellId }

export type MapState = Pick<ZimbabweGameState, 'tiles' | 'waterTiles' | 'resourceTiles'>

export type TableState = MapState & Pick<ZimbabweGameState, 'monuments' | 'craftsmen'>

export function craftsmanCells(type: CraftsmanType, cell: CellId, turned: boolean): CellId[] {
    const { width, height } = CRAFTSMEN[type]
    const origin = cellPoint(cell)
    const columns = turned ? height : width
    const rows = turned ? width : height
    const cells: CellId[] = []
    for (let y = 0; y < rows; y++) {
        for (let x = 0; x < columns; x++) cells.push(cellId({ x: origin.x + x, y: origin.y + y }))
    }
    return cells
}

export function cellsOf(craftsman: Craftsman): CellId[] {
    return craftsmanCells(craftsman.type, craftsman.cell, craftsman.turned)
}

export function canTurn(type: CraftsmanType): boolean {
    const { width, height } = CRAFTSMEN[type]
    return width !== height
}

export class Board {
    readonly squares: Map<CellId, Square>
    private readonly bodies = new Map<CellId, number>()
    private readonly occupied = new Set<CellId>()
    private readonly worked = new Set<CellId>()

    constructor(state: TableState) {
        this.squares = this.printedSquares(state.tiles)
        for (const tile of state.waterTiles) {
            for (const cell of tile.cells) this.change(cell, { water: true })
        }
        for (const tile of state.resourceTiles) this.change(tile.cell, { resource: tile.resource })
        this.findWaterBodies()
        for (const monument of state.monuments) this.occupied.add(monument.cell)
        for (const craftsman of state.craftsmen) {
            for (const cell of cellsOf(craftsman)) {
                this.occupied.add(cell)
                this.worked.add(cell)
            }
        }
    }

    private printedSquares(tiles: readonly PlacedTile[]): Map<CellId, Square> {
        const squares = new Map<CellId, Square>()
        for (const tile of tiles) {
            for (let y = 0; y < TILE_SIZE; y++) {
                for (let x = 0; x < TILE_SIZE; x++) {
                    const point = { x: tile.column * TILE_SIZE + x, y: tile.row * TILE_SIZE + y }
                    const cell = cellId(point)
                    squares.set(cell, {
                        ...point,
                        cell,
                        ...tileSquare(tile.tileId, tile.rotation, { x, y })
                    })
                }
            }
        }
        return squares
    }

    private change(cell: CellId, change: Partial<Square>) {
        const square = this.squares.get(cell)
        assertExists(square, `The map has no square ${cell}`)
        this.squares.set(cell, { ...square, ...change })
    }

    // Water squares that touch along a side are one body of water.
    private findWaterBodies() {
        this.groupsTouchingAlongSides((square) => square.water).forEach((cells, body) => {
            for (const cell of cells) this.bodies.set(cell, body)
        })
    }

    private groupsTouchingAlongSides(joins: (square: Square) => boolean): CellId[][] {
        const grouped = new Set<CellId>()
        const groups: CellId[][] = []
        for (const square of this.squares.values()) {
            if (!joins(square) || grouped.has(square.cell)) continue
            const group = [square.cell]
            grouped.add(square.cell)
            const pending = [square]
            for (let next = pending.pop(); next; next = pending.pop()) {
                for (const neighbour of this.around(next, ORTHOGONAL_STEPS)) {
                    if (!joins(neighbour) || grouped.has(neighbour.cell)) continue
                    grouped.add(neighbour.cell)
                    group.push(neighbour.cell)
                    pending.push(neighbour)
                }
            }
            groups.push(group)
        }
        return groups
    }

    square(cell: CellId): Square | undefined {
        return this.squares.get(cell)
    }

    around(point: Point, steps: readonly Point[] = NEIGHBOUR_STEPS): Square[] {
        return steps.flatMap((step) => {
            const square = this.squares.get(cellId({ x: point.x + step.x, y: point.y + step.y }))
            return square ? [square] : []
        })
    }

    neighbours(cell: CellId): Square[] {
        const square = this.squares.get(cell)
        return square ? this.around(square) : []
    }

    waterBody(cell: CellId): number | undefined {
        return this.bodies.get(cell)
    }

    waterCells(body: number): CellId[] {
        return [...this.bodies].filter(([, id]) => id === body).map(([cell]) => cell)
    }

    // The squares under craftsmen and resources, which Simbi's player crosses group by group.
    touchingGroups(): CellId[][] {
        return this.groupsTouchingAlongSides(
            (square) => square.resource !== undefined || this.worked.has(square.cell)
        )
    }

    isEmptyLand(cell: CellId): boolean {
        const square = this.squares.get(cell)
        return (
            square !== undefined &&
            !square.water &&
            !square.start &&
            square.resource === undefined &&
            !this.occupied.has(cell)
        )
    }

    resourceCells(resource: Resource): CellId[] {
        return [...this.squares.values()]
            .filter((square) => square.resource === resource)
            .map((square) => square.cell)
    }

    startCells(): CellId[] {
        return [...this.squares.values()].filter((square) => square.start).map((s) => s.cell)
    }

    emptyLandCells(): CellId[] {
        return [...this.squares.keys()].filter((cell) => this.isEmptyLand(cell))
    }
}
