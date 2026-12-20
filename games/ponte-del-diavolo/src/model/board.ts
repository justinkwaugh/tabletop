import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { Hydratable } from '@tabletop/common'
import { BoardSize } from './boardSize.js'
import { gridOf, MOST_SQUARES, type BoardGrid } from './squares.js'
import { Layout } from './layout.js'
import { TileColor } from './tile.js'

// A tile's id is its place in the order of play; tiles never move or leave the board.
export type Tile = Type.Static<typeof Tile>
export const Tile = Type.Object({
    id: Type.Integer({ minimum: 0, maximum: MOST_SQUARES - 1 }),
    // The square the tile fills, checked against the board as it is placed.
    square: Type.String(),
    color: TileColor
})

// A bridge's id is its place in the order of building. Its colour is its tiles'.
export type Bridge = Type.Static<typeof Bridge>
export const Bridge = Type.Object({
    id: Type.Integer({ minimum: 0, maximum: MOST_SQUARES / 2 - 1 }),
    // The squares of the two tiles it stands on, in the order the builder chose them.
    ends: Type.Tuple([Type.String(), Type.String()])
})

export type PonteBoard = Type.Static<typeof PonteBoard>
export const PonteBoard = Type.Object({
    size: Type.Enum(BoardSize),
    tiles: Type.Array(Tile, { maxItems: MOST_SQUARES }),
    bridges: Type.Array(Bridge, { maxItems: MOST_SQUARES / 2 })
})

export function emptyBoard(size: BoardSize): PonteBoard {
    return { size, tiles: [], bridges: [] }
}

const PonteBoardValidator = Compile(PonteBoard)

// Each board's layout is built once and dropped whenever a tile or bridge is added.
const layouts = new WeakMap<HydratedPonteBoard, Layout>()

export class HydratedPonteBoard extends Hydratable<typeof PonteBoard> implements PonteBoard {
    declare size: BoardSize
    declare tiles: Tile[]
    declare bridges: Bridge[]

    constructor(data: PonteBoard) {
        super(data, PonteBoardValidator)
    }

    get grid(): BoardGrid {
        return gridOf(this.size)
    }

    get layout(): Layout {
        const known = layouts.get(this)
        if (known) return known
        const layout = new Layout(this.grid)
        for (const tile of this.tiles) layout.setTile(this.grid.indexOf(tile.square), tile.color)
        for (const bridge of this.bridges) {
            const [a, b] = bridge.ends
            layout.addBridge(this.grid.indexOf(a), this.grid.indexOf(b))
        }
        layouts.set(this, layout)
        return layout
    }

    tileAt(square: string): Tile | undefined {
        return this.tiles.find((tile) => tile.square === square)
    }

    bridgeAt(square: string): Bridge | undefined {
        return this.bridges.find((bridge) => bridge.ends.includes(square))
    }

    canPlace(square: string, color: TileColor): boolean {
        return this.grid.isSquare(square) && this.layout.canPlace(this.grid.indexOf(square), color)
    }

    // Whether a turn's first tile of the colour may go on the square, leaving room for a second.
    canPlaceFirst(square: string, color: TileColor): boolean {
        return (
            this.grid.isSquare(square) &&
            this.layout.canPlaceFirst(this.grid.indexOf(square), color)
        )
    }

    canBridge(from: string, to: string): boolean {
        return (
            this.grid.isSquare(from) &&
            this.grid.isSquare(to) &&
            this.layout.canBridge(this.grid.indexOf(from), this.grid.indexOf(to))
        )
    }

    // The squares where a turn's first tile of the colour may go.
    firstPlacements(color: TileColor): string[] {
        return this.layout.firstPlacements(color).map((index) => this.nameOf(index))
    }

    placements(color: TileColor): string[] {
        return this.layout.placements(color).map((index) => this.nameOf(index))
    }

    // The tiles a bridge from the tile on `from` may reach.
    bridgeEnds(from: string): string[] {
        if (!this.grid.isSquare(from)) return []
        return this.layout.bridgeEnds(this.grid.indexOf(from)).map((index) => this.nameOf(index))
    }

    bridgeOptions(color: TileColor): [string, string][] {
        return this.layout.bridgeOptions(color).map(([a, b]) => [this.nameOf(a), this.nameOf(b)])
    }

    // The squares under a bridge, where no tile may go.
    blockedSquares(): string[] {
        return this.layout.blocked.flatMap((blocked, index) =>
            blocked ? [this.nameOf(index)] : []
        )
    }

    place(square: string, color: TileColor): Tile {
        if (!this.canPlace(square, color)) {
            throw Error(`A ${color} tile may not go on ${square}`)
        }
        const tile = { id: this.tiles.length, square, color }
        this.tiles.push(tile)
        layouts.delete(this)
        return tile
    }

    build(from: string, to: string): Bridge {
        if (!this.canBridge(from, to)) {
            throw Error(`No bridge may join ${from} and ${to}`)
        }
        const bridge: Bridge = { id: this.bridges.length, ends: [from, to] }
        this.bridges.push(bridge)
        layouts.delete(this)
        return bridge
    }

    // The tiles of one colour joined side to side with the tile on `square`.
    groupAt(square: string): string[] {
        return this.layout.group(this.grid.indexOf(square)).map((index) => this.nameOf(index))
    }

    // The colour's groups joined by its bridges, each network as the groups in it.
    networks(color: TileColor): string[][][] {
        return this.layout
            .networks(color)
            .map((network) => network.map((group) => group.map((index) => this.nameOf(index))))
    }

    private nameOf(index: number): string {
        return this.grid.squares[index]
    }
}
