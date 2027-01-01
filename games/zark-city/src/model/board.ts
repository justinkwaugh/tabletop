import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import {
    Coordinate,
    HydratedPyramidBoard,
    isConnected,
    isSpace,
    neighbours,
    PlacedPyramidSchema,
    PyramidStock,
    sameSpace,
    type Space,
    spaceOf
} from '@tabletop/card-territory'
import { CardId, rankOf, suitOf } from './cards.js'

// Three of each size for each of up to five colours.
export const STOCK = new PyramidStock(3, 5)
export const PieceId = STOCK.pieceId
export const FactionId = STOCK.factionId

export type Territory = Type.Static<typeof Territory>
export const Territory = Type.Object({ x: Coordinate, y: Coordinate, cardId: CardId })

export type Pyramid = Type.Static<typeof Pyramid>
export const Pyramid = PlacedPyramidSchema(PieceId)

export type Board = Type.Static<typeof Board>
export const Board = Type.Object({
    territories: Type.Array(Territory),
    pyramids: Type.Array(Pyramid)
})

const BoardValidator = Compile(Board)

// The two straight and four bent ways three cards can join, each from its first card.
const TRIPLES: readonly (readonly Space[])[] = [
    [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 2, y: 0 }
    ],
    [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 0, y: 2 }
    ],
    [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 }
    ],
    [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 1, y: 1 }
    ],
    [
        { x: 0, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 }
    ],
    [
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: 1, y: 1 }
    ]
]

// Three cards that win: all one number, or one suit in a run (in any order).
export function isPowerSet(cardIds: readonly number[]): boolean {
    if (cardIds.length !== 3) return false
    const ranks = cardIds.map(rankOf).sort((a, b) => a - b)
    const [low, middle, high] = ranks
    if (low === undefined || middle === undefined || high === undefined) return false
    if (low === high) return true
    const suits = new Set(cardIds.map(suitOf))
    return suits.size === 1 && middle === low + 1 && high === middle + 1
}

export class HydratedZarkCityBoard extends HydratedPyramidBoard<typeof Board, Territory, Pyramid> {
    constructor(data: Board) {
        super(data, BoardValidator)
    }

    protected get stock(): PyramidStock {
        return STOCK
    }

    // An empty space beside a card, where a card may be built.
    isOpening(space: Space): boolean {
        return !this.territoryAt(space) && this.hasTerritoryNextTo(space)
    }

    // The empty spaces beside a card the colour occupies.
    buildSpaces(factionId: number): Space[] {
        return this.wastelands().filter((space) =>
            neighbours(space).some((neighbour) => this.occupies(factionId, neighbour))
        )
    }

    // Whether a colour may attack a pyramid: it stands on a card the colour occupies, or beside one.
    reaches(factionId: number, pyramid: Space): boolean {
        return [spaceOf(pyramid), ...neighbours(pyramid)].some(
            (space) => this.territoryAt(space) && this.occupies(factionId, space)
        )
    }

    // Whether the card at `from` may fly to an empty space: beside another card, and leaving none
    // cut off, though a corner is enough to join them.
    canFly(from: Space, to: Space): boolean {
        if (!isSpace(to) || this.territoryAt(to) || !this.hasTerritoryNextTo(to, from)) return false
        const after = this.territories.map((each) => (sameSpace(each, from) ? to : each))
        return isConnected(after, true)
    }

    // Every group of three joined cards that make a power set, whoever stands on them.
    powerSets(): Space[][] {
        const sets: Space[][] = []
        for (const territory of this.territories) {
            for (const shape of TRIPLES) {
                const [anchor] = shape
                if (anchor === undefined) continue
                const spaces = shape.map((offset) => ({
                    x: territory.x + offset.x - anchor.x,
                    y: territory.y + offset.y - anchor.y
                }))
                const cards = spaces.flatMap((space) => {
                    const cardId = this.territoryAt(space)?.cardId
                    return cardId === undefined ? [] : [cardId]
                })
                if (isPowerSet(cards)) sets.push(spaces)
            }
        }
        return sets
    }

    // The power sets the colour alone occupies: each one wins.
    powerBlocks(factionId: number): Space[][] {
        return this.powerSets().filter((spaces) =>
            spaces.every((space) => this.controls(factionId, space))
        )
    }

    // The power sets the colour alone occupies but for one card.
    nearPowerBlocks(factionId: number): { spaces: Space[]; missing: Space }[] {
        return this.powerSets().flatMap((spaces) => {
            const [missing, ...more] = spaces.filter((space) => !this.controls(factionId, space))
            return missing && more.length === 0 ? [{ spaces, missing }] : []
        })
    }
}
