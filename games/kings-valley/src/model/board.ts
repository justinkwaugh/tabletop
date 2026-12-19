import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assert, assertExists, Color, Hydratable } from '@tabletop/common'
import { Cell, geometryOf, Side, SIDES, type Geometry } from './layouts.js'
import { Layout } from './variants.js'

// Each side's king is its first piece; its soldiers follow. A side has a piece for each cell of
// its first row, so pieces 0 to n − 1 are the light side's and n to 2n − 1 the dark side's.
export type PieceId = Type.Static<typeof PieceId>
export const PieceId = Type.Integer({ minimum: 0, maximum: 13 })

export type Piece = Type.Static<typeof Piece>
export const Piece = Type.Object({ id: PieceId, cell: Cell })

// The Moon Labyrinth's pillar stones, which players may push a step at a time.
export type PillarId = Type.Static<typeof PillarId>
export const PillarId = Type.Integer({ minimum: 0, maximum: 3 })

export type Pillar = Type.Static<typeof Pillar>
export const Pillar = Type.Object({ id: PillarId, cell: Cell })

// A pillar stone the last move pushed, and where from: it may not be pushed straight back next.
export type PillarPush = Type.Static<typeof PillarPush>
export const PillarPush = Type.Object({ id: PillarId, from: Cell })

export type KingsValleyBoard = Type.Static<typeof KingsValleyBoard>
export const KingsValleyBoard = Type.Object({
    layout: Type.Enum(Layout),
    pieces: Type.Array(Piece, { minItems: 10, maxItems: 14 }),
    pillars: Type.Array(Pillar, { maxItems: 4 }),
    lastPush: Type.Optional(PillarPush)
})

// A move one way: where the piece stops, and the cell beyond, which stopped it: a piece or
// pillar, or nothing at the board's edge.
export type Slide = { direction: number; to: Cell; stop: Cell | undefined }

const KingsValleyBoardValidator = Compile(KingsValleyBoard)

// The pieces are numbered side by side, the light side's first, each side's king first among its
// own: a piece's number alone says whose it is and whether it is the king, as the history reads
// it from a move.
export function pieceSide(id: PieceId, piecesPerSide: number): Side {
    return id < piecesPerSide ? Color.White : Color.Black
}

export function isKingPiece(id: PieceId, piecesPerSide: number): boolean {
    return id % piecesPerSide === 0
}

export class HydratedKingsValleyBoard
    extends Hydratable<typeof KingsValleyBoard>
    implements KingsValleyBoard
{
    declare layout: Layout
    declare pieces: Piece[]
    declare pillars: Pillar[]
    declare lastPush?: PillarPush

    constructor(data: KingsValleyBoard) {
        super(data, KingsValleyBoardValidator)
    }

    get geometry(): Geometry {
        return geometryOf(this.layout)
    }

    get piecesPerSide(): number {
        return this.pieces.length / SIDES.length
    }

    sideOf(id: PieceId): Side {
        return pieceSide(id, this.piecesPerSide)
    }

    isKing(id: PieceId): boolean {
        return isKingPiece(id, this.piecesPerSide)
    }

    kingOf(side: Side): Piece {
        return this.piece(side === Color.White ? 0 : this.piecesPerSide)
    }

    hasPiece(id: number): id is PieceId {
        return this.pieces.some((piece) => piece.id === id)
    }

    piece(id: PieceId): Piece {
        const piece = this.pieces.find((candidate) => candidate.id === id)
        assertExists(piece, `No piece ${id}`)
        return piece
    }

    pieceAt(cell: Cell): Piece | undefined {
        return this.pieces.find((piece) => piece.cell === cell)
    }

    piecesOf(side: Side): Piece[] {
        return this.pieces.filter((piece) => this.sideOf(piece.id) === side)
    }

    hasPillar(id: number): id is PillarId {
        return this.pillars.some((pillar) => pillar.id === id)
    }

    pillar(id: PillarId): Pillar {
        const pillar = this.pillars.find((candidate) => candidate.id === id)
        assertExists(pillar, `No pillar ${id}`)
        return pillar
    }

    pillarAt(cell: Cell): Pillar | undefined {
        return this.pillars.find((pillar) => pillar.cell === cell)
    }

    isOpen(cell: Cell): boolean {
        return (
            !this.geometry.fixedPillars.has(cell) &&
            this.pillarAt(cell) === undefined &&
            this.pieceAt(cell) === undefined
        )
    }

    // A piece slides until the next cell is the edge, a piece or a pillar; it never stops short.
    // Only a king may stop in the valley, though a soldier may slide across it.
    slides(id: PieceId): Slide[] {
        return [...this.slidesOf(id)]
    }

    slideTo(id: PieceId, to: number): Slide | undefined {
        for (const slide of this.slidesOf(id)) if (slide.to === to) return slide
        return undefined
    }

    canMove(id: PieceId): boolean {
        return !this.slidesOf(id).next().done
    }

    kingInValley(side: Side): boolean {
        return this.kingOf(side).cell === this.geometry.valley
    }

    move(id: PieceId, to: Cell): Cell {
        assert(this.slideTo(id, to) !== undefined, `Piece ${id} cannot stop on ${to}`)
        const piece = this.piece(id)
        const from = piece.cell
        piece.cell = to
        this.lastPush = undefined
        return from
    }

    // A pillar stone goes a step along a row or file to an open cell other than the valley, but
    // not straight back where the last move pushed it from.
    pushes(id: PillarId): Cell[] {
        const { cell } = this.pillar(id)
        const geometry = this.geometry
        return geometry
            .orthogonalNeighbors(cell)
            .filter(
                (to) =>
                    to !== geometry.valley &&
                    this.isOpen(to) &&
                    !(this.lastPush?.id === id && this.lastPush.from === to)
            )
    }

    push(id: PillarId, to: Cell): Cell {
        assert(this.pushes(id).includes(to), `Pillar ${id} cannot be pushed to ${to}`)
        const pillar = this.pillar(id)
        const from = pillar.cell
        pillar.cell = to
        this.lastPush = { id, from }
        return from
    }

    private *slidesOf(id: PieceId): Generator<Slide> {
        const from = this.piece(id).cell
        const geometry = this.geometry
        for (let direction = 0; direction < geometry.directions; direction += 1) {
            let to: Cell | undefined
            let next = geometry.neighbor(from, direction)
            while (next !== undefined && this.isOpen(next)) {
                to = next
                next = geometry.neighbor(next, direction)
            }
            if (to === undefined) continue
            if (to === geometry.valley && !this.isKing(id)) continue
            yield { direction, to, stop: next }
        }
    }
}
