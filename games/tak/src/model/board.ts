import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assert, assertExists, Hydratable, OffsetCoordinates } from '@tabletop/common'
import {
    BoardSize,
    DIRECTIONS,
    type Direction,
    isSpace,
    neighborsOf,
    spaceKey,
    spacesOf,
    stepFrom
} from './geometry.js'
import {
    isCapstone,
    PIECE_SETS,
    pieceColor,
    pieceCount,
    pieceIdsOf,
    PieceKind,
    type PieceColor
} from './pieces.js'

// An occupied space and its stack of piece ids, listed from the bottom up. `wall` marks a standing
// stone on top; only the top piece can stand. Empty spaces are not stored.
export type Stack = Type.Static<typeof Stack>
export const Stack = Type.Object({
    coords: OffsetCoordinates,
    pieces: Type.Array(Type.Integer({ minimum: 0, maximum: 83 }), { minItems: 1 }),
    wall: Type.Optional(Type.Literal(true))
})

export type TakBoard = Type.Static<typeof TakBoard>
export const TakBoard = Type.Object({
    size: BoardSize,
    stacks: Type.Array(Stack)
})

// A stack move as PTN gives it: the pieces dropped on each space along the way, nearest first.
export type StackMove = { direction: Direction; drops: number[] }

export enum PlacedAs {
    Flat = 'flat',
    Wall = 'wall',
    Capstone = 'capstone'
}

export function emptyBoard(size: BoardSize): TakBoard {
    return { size, stacks: [] }
}

const TakBoardValidator = Compile(TakBoard)

export class HydratedTakBoard extends Hydratable<typeof TakBoard> implements TakBoard {
    declare size: BoardSize
    declare stacks: Stack[]

    constructor(data: TakBoard) {
        super(data, TakBoardValidator)
    }

    isSpace(coords: OffsetCoordinates): boolean {
        return isSpace(this.size, coords)
    }

    spaces(): readonly OffsetCoordinates[] {
        return spacesOf(this.size)
    }

    private stackOn(coords: OffsetCoordinates): Stack | undefined {
        return this.stacks.find(
            (stack) => stack.coords.col === coords.col && stack.coords.row === coords.row
        )
    }

    stackAt(coords: OffsetCoordinates): readonly number[] {
        return this.stackOn(coords)?.pieces ?? []
    }

    isEmpty(coords: OffsetCoordinates): boolean {
        return this.isSpace(coords) && this.stackOn(coords) === undefined
    }

    topAt(coords: OffsetCoordinates): number | undefined {
        return this.stackOn(coords)?.pieces.at(-1)
    }

    isWallAt(coords: OffsetCoordinates): boolean {
        return this.stackOn(coords)?.wall === true
    }

    isCapstoneAt(coords: OffsetCoordinates): boolean {
        const top = this.topAt(coords)
        return top !== undefined && isCapstone(this.size, top)
    }

    // A stack belongs to the colour of its top piece.
    ownerAt(coords: OffsetCoordinates): PieceColor | undefined {
        const top = this.topAt(coords)
        return top === undefined ? undefined : pieceColor(this.size, top)
    }

    emptySpaces(): OffsetCoordinates[] {
        return this.spaces().filter((coords) => this.isEmpty(coords))
    }

    isFull(): boolean {
        return this.stacks.length === this.size * this.size
    }

    piecesOnBoard(): number {
        return this.stacks.reduce((count, stack) => count + stack.pieces.length, 0)
    }

    private onBoard(color: PieceColor, kind: PieceKind): Set<number> {
        const ids = new Set(pieceIdsOf(this.size, color, kind))
        const placed = new Set<number>()
        for (const stack of this.stacks) {
            for (const id of stack.pieces) if (ids.has(id)) placed.add(id)
        }
        return placed
    }

    // Pieces leave the reserve one id after another, so the next id of a kind is the first not
    // yet on the board.
    nextPieceId(color: PieceColor, kind: PieceKind): number | undefined {
        const placed = this.onBoard(color, kind)
        return pieceIdsOf(this.size, color, kind).find((id) => !placed.has(id))
    }

    reserve(color: PieceColor): { stones: number; capstones: number } {
        const set = PIECE_SETS[this.size]
        return {
            stones: set.stones - this.onBoard(color, PieceKind.Stone).size,
            capstones: set.capstones - this.onBoard(color, PieceKind.Capstone).size
        }
    }

    reserveCount(color: PieceColor): number {
        const reserve = this.reserve(color)
        return reserve.stones + reserve.capstones
    }

    place(coords: OffsetCoordinates, id: number, wall: boolean) {
        assert(this.isEmpty(coords), 'A piece is placed on an empty space')
        assert(id >= 0 && id < pieceCount(this.size), 'A piece of this board')
        this.stacks.push({
            coords: { col: coords.col, row: coords.row },
            pieces: [id],
            ...(wall ? { wall: true as const } : {})
        })
    }

    // Rules: a move carries up to the board's width off the top of a stack its owner controls, in
    // a straight line, dropping at least one piece on each space from the bottom of the carried
    // pieces. Walls and capstones cannot be covered, except that a capstone moving alone onto a
    // wall flattens it, which may end a longer move.
    isLegalMove(from: OffsetCoordinates, move: StackMove): boolean {
        const stack = this.stackAt(from)
        const top = stack.at(-1)
        if (top === undefined || move.drops.length === 0 || move.drops.length >= this.size) {
            return false
        }
        if (!move.drops.every((count) => Number.isInteger(count) && count >= 1)) return false
        const carried = move.drops.reduce((sum, count) => sum + count, 0)
        if (carried > Math.min(stack.length, this.size)) return false
        return move.drops.every((count, index) => {
            const to = stepFrom(from, move.direction, index + 1)
            if (!this.isSpace(to) || this.isCapstoneAt(to)) return false
            if (!this.isWallAt(to)) return true
            return index === move.drops.length - 1 && count === 1 && isCapstone(this.size, top)
        })
    }

    // Every legal move of the stack, one generator for the legality checks and the move lists.
    *movesFrom(from: OffsetCoordinates): Generator<StackMove> {
        const stack = this.stackAt(from)
        const top = stack.at(-1)
        if (top === undefined) return
        const capstone = isCapstone(this.size, top)
        const carryLimit = Math.min(stack.length, this.size)
        for (const direction of DIRECTIONS) {
            for (let carried = 1; carried <= carryLimit; carried++) {
                yield* this.dropsFrom(from, direction, carried, capstone, 1, [])
            }
        }
    }

    private *dropsFrom(
        from: OffsetCoordinates,
        direction: Direction,
        carrying: number,
        capstone: boolean,
        distance: number,
        dropped: number[]
    ): Generator<StackMove> {
        const to = stepFrom(from, direction, distance)
        if (!this.isSpace(to) || this.isCapstoneAt(to)) return
        if (this.isWallAt(to)) {
            if (capstone && carrying === 1) yield { direction, drops: [...dropped, 1] }
            return
        }
        for (let count = 1; count <= carrying; count++) {
            if (count === carrying) {
                yield { direction, drops: [...dropped, count] }
            } else {
                yield* this.dropsFrom(from, direction, carrying - count, capstone, distance + 1, [
                    ...dropped,
                    count
                ])
            }
        }
    }

    hasMoveFrom(from: OffsetCoordinates): boolean {
        return !this.movesFrom(from).next().done
    }

    stacksOf(color: PieceColor): OffsetCoordinates[] {
        return this.stacks
            .filter((stack) => this.ownerAt(stack.coords) === color)
            .map((stack) => stack.coords)
    }

    // Moves the stack and reports whether a capstone flattened a wall at the end.
    moveStack(from: OffsetCoordinates, move: StackMove): { flattened: boolean } {
        assert(this.isLegalMove(from, move), 'A legal move')
        const origin = this.stackOn(from)
        assertExists(origin, 'A stack to move')
        const carried = move.drops.reduce((sum, count) => sum + count, 0)
        const hand = origin.pieces.splice(origin.pieces.length - carried, carried)
        const carriedWall = origin.wall === true
        delete origin.wall
        if (origin.pieces.length === 0) {
            this.stacks = this.stacks.filter((stack) => stack !== origin)
        }
        let flattened = false
        move.drops.forEach((count, index) => {
            const to = stepFrom(from, move.direction, index + 1)
            const dropped = hand.splice(0, count)
            let target = this.stackOn(to)
            if (target === undefined) {
                target = { coords: { col: to.col, row: to.row }, pieces: [] }
                this.stacks.push(target)
            }
            if (target.wall) {
                flattened = true
                delete target.wall
            }
            target.pieces.push(...dropped)
            if (hand.length === 0 && carriedWall) target.wall = true
        })
        return { flattened }
    }

    // A space counts toward a road when its top is a flat stone or a capstone of the colour.
    private isRoadSpace(coords: OffsetCoordinates, color: PieceColor): boolean {
        return this.ownerAt(coords) === color && !this.isWallAt(coords)
    }

    // A road joins opposite edges through orthogonally connected road spaces. Returns the spaces of
    // a shortest such path, or undefined.
    roadOf(color: PieceColor): OffsetCoordinates[] | undefined {
        const across = this.roadBetween(
            color,
            (coords) => coords.col === 0,
            (coords) => coords.col === this.size - 1
        )
        return (
            across ??
            this.roadBetween(
                color,
                (coords) => coords.row === 0,
                (coords) => coords.row === this.size - 1
            )
        )
    }

    hasRoad(color: PieceColor): boolean {
        return this.roadOf(color) !== undefined
    }

    private roadBetween(
        color: PieceColor,
        isStart: (coords: OffsetCoordinates) => boolean,
        isEnd: (coords: OffsetCoordinates) => boolean
    ): OffsetCoordinates[] | undefined {
        const cameFrom = new Map<number, OffsetCoordinates | undefined>()
        const queue = this.spaces().filter(
            (coords) => isStart(coords) && this.isRoadSpace(coords, color)
        )
        queue.forEach((coords) => cameFrom.set(spaceKey(this.size, coords), undefined))
        for (let index = 0; index < queue.length; index++) {
            const current = queue[index]
            if (isEnd(current)) {
                const path: OffsetCoordinates[] = []
                for (
                    let step: OffsetCoordinates | undefined = current;
                    step !== undefined;
                    step = cameFrom.get(spaceKey(this.size, step))
                ) {
                    path.unshift(step)
                }
                return path
            }
            for (const neighbor of neighborsOf(this.size, current)) {
                const key = spaceKey(this.size, neighbor)
                if (cameFrom.has(key) || !this.isRoadSpace(neighbor, color)) continue
                cameFrom.set(key, current)
                queue.push(neighbor)
            }
        }
        return undefined
    }

    // Flat stones on top count for the flat win; walls and capstones do not.
    flatCount(color: PieceColor): number {
        return this.stacks.filter(
            (stack) =>
                this.ownerAt(stack.coords) === color &&
                stack.wall !== true &&
                !this.isCapstoneAt(stack.coords)
        ).length
    }

    copy(): HydratedTakBoard {
        return new HydratedTakBoard(structuredClone({ size: this.size, stacks: this.stacks }))
    }
}
