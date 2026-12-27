import type { TileColor } from './tile.js'
import type { BoardGrid, Square } from './squares.js'

// An island is exactly this many tiles; fewer make a sandbank.
export const ISLAND_SIZE = 4

// The squares a bridge between two squares spans, or undefined when no bridge joins them. A
// bridge spans one square straight or diagonally, or two side by side as a knight's move.
export function bridgeSpan(a: Square, b: Square): Square[] | undefined {
    const dc = b.column - a.column
    const dr = b.row - a.row
    const across = Math.abs(dc)
    const along = Math.abs(dr)
    if (Math.max(across, along) !== 2) return undefined
    const sc = Math.sign(dc)
    const sr = Math.sign(dr)
    if (across === 1) {
        return [
            { column: a.column, row: a.row + sr },
            { column: a.column + sc, row: a.row + sr }
        ]
    }
    if (along === 1) {
        return [
            { column: a.column + sc, row: a.row },
            { column: a.column + sc, row: a.row + sr }
        ]
    }
    return [{ column: a.column + sc, row: a.row + sr }]
}

// Whether the bridges a–b and c–d meet seen from above, crossing or touching.
export function bridgesMeet(a: Square, b: Square, c: Square, d: Square): boolean {
    const turn = (p: Square, q: Square, r: Square) =>
        Math.sign((q.column - p.column) * (r.row - p.row) - (q.row - p.row) * (r.column - p.column))
    const within = (p: Square, q: Square, r: Square) =>
        Math.min(p.column, q.column) <= r.column &&
        r.column <= Math.max(p.column, q.column) &&
        Math.min(p.row, q.row) <= r.row &&
        r.row <= Math.max(p.row, q.row)
    const t1 = turn(a, b, c)
    const t2 = turn(a, b, d)
    const t3 = turn(c, d, a)
    const t4 = turn(c, d, b)
    if (t1 !== t2 && t3 !== t4) return true
    return (
        (t1 === 0 && within(a, b, c)) ||
        (t2 === 0 && within(a, b, d)) ||
        (t3 === 0 && within(c, d, a)) ||
        (t4 === 0 && within(c, d, b))
    )
}

export function triangular(count: number): number {
    return (count * (count + 1)) / 2
}

// What lies on each square of a board, by index, for the rule checks. A tile tried on a square
// is set and taken off again, so a check of every candidate needs no copy of the board.
export class Layout {
    readonly colors: (TileColor | undefined)[]
    // Squares under a bridge, where no tile may go.
    readonly blocked: boolean[]
    // Squares whose tile carries a bridge end.
    readonly bridged: boolean[]
    readonly bridges: (readonly [number, number])[] = []
    private readonly squares: Square[]

    constructor(readonly grid: BoardGrid) {
        const count = grid.squares.length
        this.colors = new Array<TileColor | undefined>(count).fill(undefined)
        this.blocked = new Array<boolean>(count).fill(false)
        this.bridged = new Array<boolean>(count).fill(false)
        this.squares = grid.squares.map((name) => grid.squareOf(name))
    }

    squareAt(index: number): Square {
        return this.squares[index]
    }

    indexAt({ column, row }: Square): number {
        return column + row * this.grid.side
    }

    setTile(index: number, color: TileColor) {
        this.colors[index] = color
    }

    addBridge(a: number, b: number) {
        const span = bridgeSpan(this.squares[a], this.squares[b])
        if (span === undefined) throw Error('No bridge joins these squares')
        for (const square of span) this.blocked[this.indexAt(square)] = true
        this.bridged[a] = true
        this.bridged[b] = true
        this.bridges.push([a, b])
    }

    // The tiles of one colour joined side to side with the tile at `index`.
    group(index: number): number[] {
        const color = this.colors[index]
        if (color === undefined) return []
        const found = [index]
        const seen = new Set(found)
        for (let at = 0; at < found.length; at += 1) {
            for (const next of this.grid.sideNeighbors(found[at])) {
                if (!seen.has(next) && this.colors[next] === color) {
                    seen.add(next)
                    found.push(next)
                }
            }
        }
        return found
    }

    // Every group of tiles of one colour: islands of four and sandbanks of one to three.
    groups(color: TileColor): number[][] {
        const seen = new Set<number>()
        const groups: number[][] = []
        this.colors.forEach((tile, index) => {
            if (tile !== color || seen.has(index)) return
            const group = this.group(index)
            group.forEach((member) => seen.add(member))
            groups.push(group)
        })
        return groups
    }

    // Whether a tile of the colour may go on the square: empty water, no bridge over it, no
    // group of the colour above four, and no island touching another group of its colour, even
    // at a corner.
    canPlace(index: number, color: TileColor): boolean {
        if (this.colors[index] !== undefined || this.blocked[index]) return false
        this.colors[index] = color
        const legal = this.fitsAt(index, color)
        this.colors[index] = undefined
        return legal
    }

    private fitsAt(index: number, color: TileColor): boolean {
        const group = this.group(index)
        if (group.length > ISLAND_SIZE) return false
        if (group.length === ISLAND_SIZE) {
            // Tiles of the colour beside the island are in it, so only corners can touch.
            const members = new Set(group)
            return group.every((member) =>
                this.grid
                    .cornerNeighbors(member)
                    .every((corner) => members.has(corner) || this.colors[corner] !== color)
            )
        }
        // A sandbank may meet another at a corner, never an island.
        return this.grid
            .cornerNeighbors(index)
            .every(
                (corner) =>
                    this.colors[corner] !== color ||
                    group.includes(corner) ||
                    this.group(corner).length !== ISLAND_SIZE
            )
    }

    placements(color: TileColor): number[] {
        return this.colors.flatMap((_, index) => (this.canPlace(index, color) ? [index] : []))
    }

    // The squares where a turn's first tile may go: those that leave a place for the second.
    firstPlacements(color: TileColor): number[] {
        return this.placements(color).filter((first) => this.leavesSecond(first, color))
    }

    canPlaceTwo(color: TileColor): boolean {
        return this.placements(color).some((first) => this.leavesSecond(first, color))
    }

    canPlaceFirst(index: number, color: TileColor): boolean {
        return this.canPlace(index, color) && this.leavesSecond(index, color)
    }

    private leavesSecond(first: number, color: TileColor): boolean {
        this.colors[first] = color
        const second = this.colors.some((_, index) => this.canPlace(index, color))
        this.colors[first] = undefined
        return second
    }

    // Whether a bridge may join the tiles on `a` and `b`: both of one colour, neither carrying a
    // bridge already, no tile on the water between, and no other bridge crossed or touched.
    canBridge(a: number, b: number): boolean {
        const color = this.colors[a]
        if (color === undefined || this.colors[b] !== color) return false
        if (this.bridged[a] || this.bridged[b]) return false
        const from = this.squares[a]
        const to = this.squares[b]
        const span = bridgeSpan(from, to)
        if (span === undefined) return false
        if (span.some((square) => this.colors[this.indexAt(square)] !== undefined)) return false
        return this.bridges.every(
            ([c, d]) => !bridgesMeet(from, to, this.squares[c], this.squares[d])
        )
    }

    // The tiles a bridge from the tile on `from` may reach.
    bridgeEnds(from: number): number[] {
        const { column, row } = this.squares[from]
        const ends: number[] = []
        for (let dc = -2; dc <= 2; dc += 1) {
            for (let dr = -2; dr <= 2; dr += 1) {
                const to = { column: column + dc, row: row + dr }
                if (to.column < 0 || to.row < 0) continue
                if (to.column >= this.grid.side || to.row >= this.grid.side) continue
                const index = this.indexAt(to)
                if (this.canBridge(from, index)) ends.push(index)
            }
        }
        return ends
    }

    // Every bridge the colour may build, each once, lower index first.
    bridgeOptions(color: TileColor): [number, number][] {
        return this.colors.flatMap((tile, from) =>
            tile === color
                ? this.bridgeEnds(from)
                      .filter((to) => to > from)
                      .map((to): [number, number] => [from, to])
                : []
        )
    }

    canBuildBridge(color: TileColor): boolean {
        return this.colors.some(
            (tile, from) =>
                tile === color && !this.bridged[from] && this.bridgeEnds(from).length > 0
        )
    }

    // The colour's groups joined by its bridges, each network as the groups in it.
    networks(color: TileColor): number[][][] {
        const groups = this.groups(color)
        const groupOf = new Map<number, number>()
        groups.forEach((group, at) => group.forEach((index) => groupOf.set(index, at)))
        const parent = groups.map((_, at) => at)
        const root = (at: number): number =>
            parent[at] === at ? at : (parent[at] = root(parent[at]))
        for (const [a, b] of this.bridges) {
            const ga = groupOf.get(a)
            const gb = groupOf.get(b)
            if (ga !== undefined && gb !== undefined) parent[root(ga)] = root(gb)
        }
        const byRoot = new Map<number, number[][]>()
        groups.forEach((group, at) => {
            const network = byRoot.get(root(at)) ?? []
            network.push(group)
            byRoot.set(root(at), network)
        })
        return [...byRoot.values()]
    }

    // Each network scores 1, 3, 6, 10, … for its 1, 2, 3, 4, … islands; sandbanks link islands
    // but score nothing.
    score(color: TileColor): number {
        return this.networks(color).reduce(
            (total, network) =>
                total + triangular(network.filter((group) => group.length === ISLAND_SIZE).length),
            0
        )
    }

    islandCount(color: TileColor): number {
        return this.groups(color).filter((group) => group.length === ISLAND_SIZE).length
    }

    bridgeCount(color: TileColor): number {
        return this.bridges.filter(([a]) => this.colors[a] === color).length
    }
}
