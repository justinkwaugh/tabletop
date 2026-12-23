import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { assert, assertExists, Color, Hydratable } from '@tabletop/common'
import {
    Facing,
    facingAlong,
    isSquare,
    neighborsOf,
    QUEEN_STEPS,
    queenStepBetween,
    SQUARE_COUNT,
    Square,
    stepFrom,
    type Step
} from './squares.js'

export type AmazonColor = Type.Static<typeof AmazonColor>
export const AmazonColor = Type.Union([Type.Literal(Color.White), Type.Literal(Color.Black)])

// White moves first.
export const SIDES = [Color.White, Color.Black] as const

export const AMAZONS_PER_SIDE = 4
export const AMAZON_COUNT = AMAZONS_PER_SIDE * SIDES.length
export const MOST_ARROWS = SQUARE_COUNT - AMAZON_COUNT

export type AmazonId = Type.Static<typeof AmazonId>
export const AmazonId = Type.Integer({ minimum: 0, maximum: AMAZON_COUNT - 1 })

export type Amazon = Type.Static<typeof Amazon>
// She faces the way she last moved or shot.
export const Amazon = Type.Object({ id: AmazonId, square: Square, facing: Facing })

// An arrow's id is its place in the order shot; an arrow never moves. It points the way
// it was shot, and so leans back towards the amazon who shot it.
export type Arrow = Type.Static<typeof Arrow>
export const Arrow = Type.Object({
    id: Type.Integer({ minimum: 0, maximum: MOST_ARROWS - 1 }),
    square: Square,
    facing: Facing
})

export type AmazonsBoard = Type.Static<typeof AmazonsBoard>
export const AmazonsBoard = Type.Object({
    amazons: Type.Array(Amazon, { minItems: AMAZON_COUNT, maxItems: AMAZON_COUNT }),
    arrows: Type.Array(Arrow, { maxItems: MOST_ARROWS })
})

export function amazonColor(id: AmazonId): AmazonColor {
    return id < AMAZONS_PER_SIDE ? Color.White : Color.Black
}

export function otherColor(color: AmazonColor): AmazonColor {
    return color === Color.White ? Color.Black : Color.White
}

// A part of the board an amazon could ever reach: squares joined by a king's step that hold no
// arrow, with the empty squares in it and the amazons standing in it.
export type Region = {
    empty: Square[]
    amazonIds: AmazonId[]
    // The one side whose amazons stand in it, if only one side's do.
    owner?: AmazonColor
}

export type Territory = {
    // Empty squares in regions only that side's amazons stand in.
    [Color.White]: number
    [Color.Black]: number
    // Empty squares in regions both sides' amazons stand in.
    contested: number
    // No region holds amazons of both sides.
    sealed: boolean
}

const AmazonsBoardValidator = Compile(AmazonsBoard)

const EMPTY = 0
const AMAZON = 1
const ARROW = 2

type Derived = { cells: Uint8Array; regions?: Region[] }

const derived = new WeakMap<HydratedAmazonsBoard, Derived>()

export class HydratedAmazonsBoard extends Hydratable<typeof AmazonsBoard> implements AmazonsBoard {
    declare amazons: Amazon[]
    declare arrows: Arrow[]

    constructor(data: AmazonsBoard) {
        super(data, AmazonsBoardValidator)
    }

    amazon(id: AmazonId): Amazon {
        const amazon = this.amazons.find((candidate) => candidate.id === id)
        assertExists(amazon, `No amazon ${id}`)
        return amazon
    }

    amazonAt(square: Square): Amazon | undefined {
        return this.amazons.find((amazon) => amazon.square === square)
    }

    arrowAt(square: Square): Arrow | undefined {
        return this.arrows.find((arrow) => arrow.square === square)
    }

    amazonsOf(color: AmazonColor): Amazon[] {
        return this.amazons.filter((amazon) => amazonColor(amazon.id) === color)
    }

    isEmpty(square: number): boolean {
        return isSquare(square) && this.derived().cells[square] === EMPTY
    }

    // Every empty square a queen's move from `from` reaches.
    reachFrom(from: Square): Square[] {
        return [...this.reach(from)]
    }

    canReach(from: Square, to: number): boolean {
        if (!isSquare(to)) return false
        const step = queenStepBetween(from, to)
        if (step === undefined) return false
        for (const square of this.line(from, step)) {
            if (square === to) return true
        }
        return false
    }

    canMove(color: AmazonColor): boolean {
        return this.amazonsOf(color).some((amazon) => !this.reach(amazon.square).next().done)
    }

    movableAmazons(color: AmazonColor): Amazon[] {
        return this.amazonsOf(color).filter((amazon) => !this.reach(amazon.square).next().done)
    }

    moveAmazon(id: AmazonId, to: Square): Square {
        const amazon = this.amazon(id)
        assert(this.canReach(amazon.square, to), `Amazon ${id} cannot reach ${to}`)
        const from = amazon.square
        amazon.square = to
        amazon.facing = facingAlong(from, to)
        derived.delete(this)
        return from
    }

    shoot(from: Square, to: Square): Arrow {
        assert(this.canReach(from, to), `No arrow from ${from} reaches ${to}`)
        const shooter = this.amazonAt(from)
        assertExists(shooter, `An amazon shoots from ${from}`)
        const facing = facingAlong(from, to)
        shooter.facing = facing
        const arrow = { id: this.arrows.length, square: to, facing }
        this.arrows.push(arrow)
        derived.delete(this)
        return arrow
    }

    regions(): Region[] {
        const state = this.derived()
        state.regions ??= this.findRegions(state.cells)
        return state.regions
    }

    regionOf(square: Square): Region {
        const region = this.regions().find(
            (candidate) =>
                candidate.empty.includes(square) ||
                candidate.amazonIds.some((id) => this.amazon(id).square === square)
        )
        assertExists(region, `${square} holds an arrow`)
        return region
    }

    // The empty squares an amazon could still ever reach.
    roomOf(id: AmazonId): number {
        return this.regionOf(this.amazon(id).square).empty.length
    }

    territory(): Territory {
        const territory: Territory = {
            [Color.White]: 0,
            [Color.Black]: 0,
            contested: 0,
            sealed: true
        }
        for (const region of this.regions()) {
            if (region.amazonIds.length === 0) continue
            if (region.owner === undefined) {
                territory.contested += region.empty.length
                territory.sealed = false
            } else {
                territory[region.owner] += region.empty.length
            }
        }
        return territory
    }

    private *reach(from: Square): Generator<Square> {
        for (const step of QUEEN_STEPS) yield* this.line(from, step)
    }

    private *line(from: Square, step: Step): Generator<Square> {
        const { cells } = this.derived()
        for (
            let square = stepFrom(from, step);
            square !== undefined && cells[square] === EMPTY;
            square = stepFrom(square, step)
        ) {
            yield square
        }
    }

    private derived(): Derived {
        let state = derived.get(this)
        if (state === undefined) {
            const cells = new Uint8Array(SQUARE_COUNT)
            for (const amazon of this.amazons) cells[amazon.square] = AMAZON
            for (const arrow of this.arrows) cells[arrow.square] = ARROW
            state = { cells }
            derived.set(this, state)
        }
        return state
    }

    private findRegions(cells: Uint8Array): Region[] {
        const seen = new Uint8Array(SQUARE_COUNT)
        const regions: Region[] = []
        for (let start = 0; start < SQUARE_COUNT; start += 1) {
            if (seen[start] || cells[start] === ARROW) continue
            seen[start] = 1
            const region: Region = { empty: [], amazonIds: [] }
            const frontier = [start]
            for (let square = frontier.pop(); square !== undefined; square = frontier.pop()) {
                if (cells[square] === EMPTY) region.empty.push(square)
                else region.amazonIds.push(this.amazonIdAt(square))
                for (const next of neighborsOf(square)) {
                    if (!seen[next] && cells[next] !== ARROW) {
                        seen[next] = 1
                        frontier.push(next)
                    }
                }
            }
            region.empty.sort((a, b) => a - b)
            region.amazonIds.sort((a, b) => a - b)
            const colors = new Set(region.amazonIds.map(amazonColor))
            const [only] = colors
            if (colors.size === 1) region.owner = only
            regions.push(region)
        }
        return regions
    }

    private amazonIdAt(square: Square): AmazonId {
        const amazon = this.amazonAt(square)
        assertExists(amazon, `No amazon on ${square}`)
        return amazon.id
    }
}
