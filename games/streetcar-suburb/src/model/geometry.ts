import * as Type from 'typebox'
import type { Point } from '@tabletop/common'

// The designer's board: 52 hexagons, points up, in rows of 8, 7, 6, 5, 5, 6, 7 and 8. Spaces are
// named as Abstract Play names them: a letter for the row, A nearest the first player, and a number
// for the column of an 8 × 8 grid whose even rows, counted from the far side, sit half a space to the
// right.
const ROWS: readonly { first: number; last: number }[] = [
    { first: 0, last: 7 },
    { first: 0, last: 6 },
    { first: 1, last: 6 },
    { first: 1, last: 5 },
    { first: 2, last: 6 },
    { first: 1, last: 6 },
    { first: 1, last: 7 },
    { first: 0, last: 7 }
]
const ROW_LETTERS = 'ABCDEFGH'

export const CELL_COUNT = 52
export type Cell = Type.Static<typeof Cell>
export const Cell = Type.Integer({ minimum: 0, maximum: CELL_COUNT - 1 })

export enum Direction {
    E = 'E',
    NE = 'NE',
    NW = 'NW',
    W = 'W',
    SW = 'SW',
    SE = 'SE'
}
// Anticlockwise from the right, as the edges' midpoints lie round a cell's centre.
export const DIRECTIONS: readonly Direction[] = [
    Direction.E,
    Direction.NE,
    Direction.NW,
    Direction.W,
    Direction.SW,
    Direction.SE
]

export type CellPlace = { name: string; row: number; column: number; at: Point }
export type Corner = { at: Point; cells: Cell[]; edges: number[] }
// An edge's name comes from a cell it bounds: the cell it lies E, NE or NW of, where it has one.
export type Side = {
    name: string
    corners: [number, number]
    cells: Cell[]
    named: { cell: Cell; direction: Direction }
}

// A space is one unit wide across its flats; plan coordinates run x to the right and y away from
// the first player, from the board's middle.
export const CORNER_RADIUS = 1 / Math.sqrt(3)
const ROW_STEP = Math.sqrt(3) / 2

function cellPlaces(): CellPlace[] {
    const places: CellPlace[] = []
    ROWS.forEach(({ first, last }, row) => {
        const shifted = (ROWS.length - 1 - row) % 2 === 0
        for (let column = first; column <= last; column += 1) {
            places.push({
                name: `${ROW_LETTERS[row]}${column + 1}`,
                row,
                column,
                at: {
                    x: column + (shifted ? 0.5 : 0) - 3.75,
                    y: (row - (ROWS.length - 1) / 2) * ROW_STEP
                }
            })
        }
    })
    return places
}

function key(p: Point): string {
    return `${Math.round(p.x * 1e5)},${Math.round(p.y * 1e5)}`
}

function cornerAt(centre: Point, k: number): Point {
    const angle = Math.PI / 6 + (k * Math.PI) / 3
    return {
        x: centre.x + CORNER_RADIUS * Math.cos(angle),
        y: centre.y + CORNER_RADIUS * Math.sin(angle)
    }
}

export class TownGeometry {
    readonly cells: readonly CellPlace[]
    readonly corners: readonly Corner[]
    readonly sides: readonly Side[]
    private readonly neighbours: readonly Cell[][]
    private readonly cellSides: readonly number[][]
    private readonly cellCorners: readonly number[][]
    private readonly byName: ReadonlyMap<string, Cell>

    constructor() {
        this.cells = cellPlaces()
        const corners: Corner[] = []
        const cornerIds = new Map<string, number>()
        const sides: Side[] = []
        const sideIds = new Map<string, number>()
        const cellSides: number[][] = []
        const cellCorners: number[][] = []
        this.cells.forEach((place, cell) => {
            const ids = Array.from({ length: 6 }, (_, k) => {
                const at = cornerAt(place.at, k)
                let id = cornerIds.get(key(at))
                if (id === undefined) {
                    id = corners.length
                    cornerIds.set(key(at), id)
                    corners.push({ at, cells: [], edges: [] })
                }
                corners[id].cells.push(cell)
                return id
            })
            cellCorners.push(ids)
            // Corners k and k + 1 bound the side whose midpoint lies 60(k + 1) degrees round from
            // the right.
            cellSides.push(
                DIRECTIONS.map((_, k) => {
                    const direction = DIRECTIONS[(k + 1) % 6]
                    const pair: [number, number] = [ids[k], ids[(k + 1) % 6]]
                    const sideKey = [...pair].sort((a, b) => a - b).join('-')
                    let id = sideIds.get(sideKey)
                    if (id === undefined) {
                        id = sides.length
                        sideIds.set(sideKey, id)
                        sides.push({
                            name: '',
                            corners: pair,
                            cells: [],
                            named: { cell, direction }
                        })
                    }
                    const side = sides[id]
                    side.cells.push(cell)
                    if (
                        direction === Direction.E ||
                        direction === Direction.NE ||
                        direction === Direction.NW
                    ) {
                        side.named = { cell, direction }
                    }
                    return id
                })
            )
        })
        sides.forEach((side, id) => {
            side.name = `${this.cells[side.named.cell].name}${side.named.direction}`
            for (const corner of side.corners) corners[corner].edges.push(id)
        })
        this.corners = corners
        this.sides = sides
        this.cellSides = cellSides
        this.cellCorners = cellCorners
        this.neighbours = this.cells.map((_, cell) =>
            cellSides[cell].flatMap((id) => sides[id].cells.filter((other) => other !== cell))
        )
        this.byName = new Map(this.cells.map((place, cell) => [place.name, cell]))
    }

    isCell(value: number): value is Cell {
        return Number.isInteger(value) && value >= 0 && value < this.cells.length
    }

    isEdge(value: number): value is EdgeId {
        return Number.isInteger(value) && value >= 0 && value < this.sides.length
    }

    neighboursOf(cell: Cell): readonly Cell[] {
        return this.neighbours[cell]
    }

    edgesOf(cell: Cell): readonly EdgeId[] {
        return this.cellSides[cell]
    }

    cornersOf(cell: Cell): readonly CornerId[] {
        return this.cellCorners[cell]
    }

    edgeCorners(edge: EdgeId): readonly [CornerId, CornerId] {
        return this.sides[edge].corners
    }

    // The edges that share a corner with this one.
    edgesTouching(edge: EdgeId): EdgeId[] {
        return this.sides[edge].corners.flatMap((corner) =>
            this.corners[corner].edges.filter((other) => other !== edge)
        )
    }

    cellNamed(name: string): Cell {
        const cell = this.byName.get(name.toUpperCase())
        if (cell === undefined) throw Error(`No space ${name}`)
        return cell
    }

    edgeNamed(name: string): EdgeId {
        const id = this.sides.findIndex((side) => side.name === name.toUpperCase())
        if (id < 0) throw Error(`No edge ${name}`)
        return id
    }

    cellName(cell: Cell): string {
        return this.cells[cell].name
    }

    edgeName(edge: EdgeId): string {
        return this.sides[edge].name
    }
}

export const TOWN = new TownGeometry()

export const EDGE_COUNT = TOWN.sides.length
export type EdgeId = Type.Static<typeof EdgeId>
export const EdgeId = Type.Integer({ minimum: 0, maximum: EDGE_COUNT - 1 })

export const CORNER_COUNT = TOWN.corners.length
export type CornerId = number
