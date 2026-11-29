import * as Type from 'typebox'
import { Clone } from 'typebox/value'
import {
    assert,
    assertExists,
    CardinalDirection,
    deepFreeze,
    createCoordinatedNode,
    RectilinearGrid,
    type RectilinearGridNode
} from '@tabletop/common'

export const StockMarketSpace = Type.Object(
    {
        id: Type.String(),
        price: Type.Integer({ minimum: 0 }),
        row: Type.Integer({ minimum: 0 }),
        column: Type.Integer({ minimum: 0 }),
        color: Type.String(),
        moves: Type.Record(Type.String(), Type.String())
    },
    { additionalProperties: false }
)
export type StockMarketSpace = Type.Static<typeof StockMarketSpace>
export const StockMarketStack = Type.Object(
    { spaceId: Type.String(), companyIds: Type.Array(Type.String()) },
    { additionalProperties: false }
)
export type StockMarketStack = Type.Static<typeof StockMarketStack>
export const StockMarket = Type.Object(
    { stacks: Type.Array(StockMarketStack) },
    { additionalProperties: false }
)
export type StockMarket = Type.Static<typeof StockMarket>

export function createRectangularStockMarketSpaces(
    rows: readonly (readonly (number | null)[])[],
    color: (row: number, column: number) => string
): StockMarketSpace[] {
    const grid = new RectilinearGrid<RectilinearGridNode & { space: StockMarketSpace }>()
    const spaces: StockMarketSpace[] = []
    for (const [row, prices] of rows.entries())
        for (const [column, price] of prices.entries()) {
            if (price === null) continue
            const space: StockMarketSpace = {
                id: `${row}:${column}`,
                price,
                row,
                column,
                color: color(row, column),
                moves: {}
            }
            spaces.push(space)
            grid.setNode({
                ...createCoordinatedNode({ row, col: column }),
                space
            })
        }
    for (const node of grid) {
        for (const [move, direction] of [
            ['up', CardinalDirection.North],
            ['down', CardinalDirection.South],
            ['left', CardinalDirection.West],
            ['right', CardinalDirection.East]
        ] as const) {
            const neighbor = grid.neighborOf(node, direction)
            if (neighbor) node.space.moves[move] = neighbor.space.id
        }
    }
    return spaces
}

/**
 * A one-row market. Family round-end and sale moves go up and down, so on one row those are
 * aliases of right and left.
 */
export function createLinearStockMarketSpaces(
    prices: readonly number[],
    color: (price: number) => string,
    {
        rowLength = prices.length,
        zigzag = false
    }: {
        /** Spaces drawn in each row, where a long market wraps onto several; moves stay along it. */
        rowLength?: number
        /** Spaces alternate between two rows, each a column on from the last, as a zig-zag track prints. */
        zigzag?: boolean
    } = {}
): StockMarketSpace[] {
    return createRectangularStockMarketSpaces([prices], (_, column) => color(prices[column])).map(
        (space) => ({
            ...space,
            row: zigzag ? space.column % 2 : Math.floor(space.column / rowLength),
            column: zigzag ? space.column : space.column % rowLength,
            moves: {
                ...space.moves,
                ...(space.moves.right ? { up: space.moves.right } : {}),
                ...(space.moves.left ? { down: space.moves.left } : {})
            }
        })
    )
}

export type MarketWalk = { space: StockMarketSpace; steps: number }

/** A title's printed stock market; the State records only where company markers stand. */
export class StockMarketChart {
    readonly spaces: readonly StockMarketSpace[]
    private readonly spacesById: ReadonlyMap<string, StockMarketSpace>

    constructor(spaces: readonly StockMarketSpace[]) {
        const definition = Clone(spaces)
        this.spacesById = new Map(definition.map((space) => [space.id, space]))
        assert(this.spacesById.size === definition.length, 'Duplicate stock market space')
        for (const space of definition)
            for (const next of Object.values(space.moves)) this.space(next)
        deepFreeze(definition)
        this.spaces = definition
    }

    space(spaceId: string): StockMarketSpace {
        const space = this.spacesById.get(spaceId)
        assertExists(space, `Unknown stock market space: ${spaceId}`)
        return space
    }

    companySpace(market: StockMarket, companyId: string): StockMarketSpace {
        return this.space(companyMarketSpaceId(market, companyId))
    }

    move(spaceId: string, direction: string, steps: number): StockMarketSpace {
        return this.walk(spaceId, direction, steps).space
    }

    walk(spaceId: string, direction: string, steps: number): MarketWalk {
        let space = this.space(spaceId)
        let taken = 0
        for (; taken < steps; taken++) {
            const next = space.moves[direction]
            if (!next) break
            space = this.space(next)
        }
        return { space, steps: taken }
    }

    placeMarker(market: StockMarket, companyId: string, spaceId: string): void {
        this.space(spaceId)
        placeStockMarker(market, companyId, spaceId)
    }

    /** The move a company's marker would make, leaving it in place. */
    companyMove(
        market: StockMarket,
        companyId: string,
        direction: string,
        steps: number
    ): Required<StockMarketMove> {
        const from = companyMarketSpaceId(market, companyId)
        const walked = this.walk(from, direction, steps)
        return {
            companyId,
            fromMarketSpaceId: from,
            toMarketSpaceId: walked.space.id,
            steps: walked.steps
        }
    }

    moveCompanyMarker(
        market: StockMarket,
        companyId: string,
        direction: string,
        steps: number
    ): StockMarketMove | undefined {
        const move = this.companyMove(market, companyId, direction, steps)
        if (!move.steps) return undefined
        this.placeMarker(market, companyId, move.toMarketSpaceId)
        return move
    }

    dividendMove(market: StockMarket, companyId: string, paying: boolean): StockMarketMove {
        const from = this.companySpace(market, companyId)
        const direction = paying ? 'right' : 'left'
        const to = from.moves[direction] ?? from.moves[paying ? 'up' : 'down'] ?? from.id
        return {
            companyId,
            fromMarketSpaceId: from.id,
            toMarketSpaceId: to,
            steps: to === from.id ? 0 : 1
        }
    }

    order(market: StockMarket): string[] {
        return [...market.stacks]
            .sort((a, b) => {
                const left = this.space(a.spaceId)
                const right = this.space(b.spaceId)
                return (
                    right.price - left.price || right.column - left.column || left.row - right.row
                )
            })
            .flatMap((stack) => stack.companyIds)
    }

    validate(market: StockMarket, companyIds: readonly string[]): void {
        assert(
            new Set(market.stacks.map((stack) => stack.spaceId)).size === market.stacks.length,
            'Duplicate market stack'
        )
        const placed = market.stacks.flatMap((stack) => stack.companyIds)
        assert(new Set(placed).size === placed.length, 'Duplicate stock market marker')
        for (const id of placed) assert(companyIds.includes(id), 'Unknown stock market company')
        for (const stack of market.stacks) this.space(stack.spaceId)
    }
}

export function companyMarketSpaceId(market: StockMarket, companyId: string): string {
    const stack = market.stacks.find((stack) => stack.companyIds.includes(companyId))
    assertExists(stack, `Company has no stock market marker: ${companyId}`)
    return stack.spaceId
}

/** Moves a company's marker to a space taken from the chart, such as a recorded move's. */
export function placeStockMarker(market: StockMarket, companyId: string, spaceId: string): void {
    const previous = market.stacks.find((stack) => stack.companyIds.includes(companyId))
    if (previous?.spaceId === spaceId) return
    if (previous) previous.companyIds.splice(previous.companyIds.indexOf(companyId), 1)
    let target = market.stacks.find((stack) => stack.spaceId === spaceId)
    if (!target) {
        target = { spaceId, companyIds: [] }
        market.stacks.push(target)
    }
    target.companyIds.push(companyId)
    market.stacks = market.stacks.filter((stack) => stack.companyIds.length > 0)
}

/**
 * Moves a company's marker under the others on its space, as though it had just arrived there:
 * for a title whose marker enters the market as the company floats, or that restacks a company
 * whose price did not move.
 */
export function restackStockMarker(market: StockMarket, companyId: string): void {
    const stack = market.stacks.find((stack) => stack.companyIds.includes(companyId))
    assertExists(stack, `Company has no stock market marker: ${companyId}`)
    stack.companyIds.splice(stack.companyIds.indexOf(companyId), 1)
    stack.companyIds.push(companyId)
}

/** A company's place in its space's stack, counting from the top. */
export function stockMarkerStackIndex(market: StockMarket, companyId: string): number {
    const stack = market.stacks.find((stack) => stack.companyIds.includes(companyId))
    assertExists(stack, `Company has no stock market marker: ${companyId}`)
    return stack.companyIds.indexOf(companyId)
}

export function removeStockMarker(market: StockMarket, companyId: string): void {
    market.stacks = market.stacks
        .map((stack) => ({
            ...stack,
            companyIds: stack.companyIds.filter((id) => id !== companyId)
        }))
        .filter((stack) => stack.companyIds.length > 0)
}

export const StockMarketMove = Type.Object(
    {
        companyId: Type.String(),
        fromMarketSpaceId: Type.String(),
        toMarketSpaceId: Type.String(),
        /** Recorded because the chart can't recount them: an 1860 dividend step is two spaces. Absent from older moves. */
        steps: Type.Optional(Type.Integer({ minimum: 0 }))
    },
    { additionalProperties: false }
)
export type StockMarketMove = Type.Static<typeof StockMarketMove>
