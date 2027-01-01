import { describe, expect, it } from 'vitest'
import * as Type from 'typebox'
import { Compile } from 'typebox/compile'
import { getPrng } from '@tabletop/common'
import {
    awaitBids,
    Coordinate,
    drawWithReshuffle,
    Facing,
    HydratedDeck,
    HydratedPyramidBoard,
    isConnected,
    isMajor,
    isSpace,
    Major,
    minorCard,
    openBids,
    OrientedPyramidSchema,
    PyramidSize,
    PyramidStock,
    rankOf,
    resized,
    seatsByBid,
    SpaceKind,
    strongestBidders,
    Suit,
    suitOf,
    targetSpaceOf,
    tarotCardName
} from './index.js'

const STOCK = new PyramidStock(5, 6)
const Territory = Type.Object({ x: Coordinate, y: Coordinate, cardId: Type.Integer() })
const Pyramid = OrientedPyramidSchema(STOCK.pieceId)
const Board = Type.Object({ territories: Type.Array(Territory), pyramids: Type.Array(Pyramid) })
type Board = Type.Static<typeof Board>
const BoardValidator = Compile(Board)

class TestBoard extends HydratedPyramidBoard<
    typeof Board,
    Type.Static<typeof Territory>,
    Type.Static<typeof Pyramid>
> {
    constructor(data: Board) {
        super(data, BoardValidator)
    }

    protected get stock() {
        return STOCK
    }
}

function board(): TestBoard {
    return new TestBoard({
        territories: [
            { x: 0, y: 0, cardId: 1 },
            { x: 1, y: 0, cardId: 2 }
        ],
        pyramids: [
            { id: 0, x: 0, y: 0, facing: Facing.Up },
            { id: 15, x: 0, y: 0, facing: Facing.East },
            { id: 1, x: 1, y: 0, facing: Facing.Up },
            { id: 2, x: 2, y: 0, facing: Facing.West }
        ]
    })
}

describe('pyramid stock', () => {
    it('reads colour and size from an id', () => {
        expect(STOCK.factionOf(16)).toBe(1)
        expect(STOCK.sizeOf(5)).toBe(PyramidSize.Medium)
        expect(STOCK.piecesOf(1, PyramidSize.Large)).toEqual([25, 26, 27, 28, 29])
        expect(new PyramidStock(3, 5).sizeOf(8)).toBe(PyramidSize.Large)
        expect(STOCK.isPieceId(90)).toBe(false)
    })

    it('grows and shrinks within the three sizes', () => {
        expect(resized(PyramidSize.Small, 1)).toBe(PyramidSize.Medium)
        expect(resized(PyramidSize.Small, -1)).toBeUndefined()
        expect(resized(PyramidSize.Large, 1)).toBeUndefined()
    })
})

describe('board', () => {
    it('tells territory, wasteland and void apart, side neighbours only', () => {
        const b = board()
        expect(b.kindOf({ x: 0, y: 0 })).toBe(SpaceKind.Territory)
        expect(b.kindOf({ x: 2, y: 0 })).toBe(SpaceKind.Wasteland)
        expect(b.kindOf({ x: 2, y: 1 })).toBe(SpaceKind.Void)
        expect(b.kindOf({ x: 2, y: 0 }, { x: 1, y: 0 })).toBe(SpaceKind.Void)
        expect(b.kindOf({ x: 0.5, y: 0 })).toBe(SpaceKind.Void)
        expect(isSpace({ x: 0.5, y: 0 })).toBe(false)
    })

    it('knows who occupies and who controls a space', () => {
        const b = board()
        expect(b.occupies(1, { x: 0, y: 0 })).toBe(true)
        expect(b.holderOf({ x: 0, y: 0 })).toBeUndefined()
        expect(b.holderOf({ x: 1, y: 0 })).toBe(0)
        expect(b.controls(0, { x: 1, y: 0 })).toBe(true)
    })

    it('finds a stash and pyramids left in the void', () => {
        const b = board()
        expect(b.freePiece(0, PyramidSize.Small)).toBe(3)
        b.removeTerritory({ x: 1, y: 0 })
        expect(b.clearVoid().map((pyramid) => pyramid.id)).toEqual([2])
        expect(b.freePiece(0, PyramidSize.Small)).toBe(2)
    })

    it('targets its own space upright and the next one lying down', () => {
        expect(targetSpaceOf({ id: 0, x: 3, y: 3, facing: Facing.Up })).toEqual({ x: 3, y: 3 })
        expect(targetSpaceOf({ id: 0, x: 3, y: 3, facing: Facing.North })).toEqual({ x: 3, y: 2 })
    })

    it('joins cards side to side, or also corner to corner', () => {
        const spaces = [
            { x: 0, y: 0 },
            { x: 1, y: 1 }
        ]
        expect(isConnected(spaces)).toBe(false)
        expect(isConnected(spaces, true)).toBe(true)
    })
})

describe('tarot', () => {
    it('numbers the majors, then each suit ace to king', () => {
        expect(isMajor(Major.World)).toBe(true)
        expect(suitOf(22)).toBe(Suit.Cups)
        expect(rankOf(minorCard(Suit.Rods, 14))).toBe(14)
        expect(tarotCardName(minorCard(Suit.Swords, 11))).toBe('Page of Swords')
        expect(tarotCardName(Major.Fool)).toBe('The Fool')
    })
})

describe('piles', () => {
    it('shuffles the discards into a new pile when it runs out', () => {
        const deck = new HydratedDeck({ items: [1, 2], remaining: 2 })
        const discard = [5, 6, 7]
        const random = getPrng(3)
        const { drawn, reshuffles } = drawWithReshuffle(deck, discard, 4, random)
        expect(drawn.slice(0, 2)).toEqual([2, 1])
        expect(drawn).toHaveLength(4)
        expect(reshuffles).toBe(1)
        expect(discard).toEqual([])
        expect(deck.count()).toBe(1)
    })

    it('leaves the cards kept on the discard pile', () => {
        const deck = new HydratedDeck({ items: [], remaining: 0 })
        const discard = [5, 6, 7]
        const { drawn } = drawWithReshuffle(deck, discard, 3, getPrng(3), [6])
        expect(drawn.toSorted()).toEqual([5, 7])
        expect(discard).toEqual([6])
        expect(drawWithReshuffle(deck, [6], 1, getPrng(3), [6])).toEqual({
            drawn: [],
            reshuffles: 0
        })
    })

    it('draws what there is when both piles run out', () => {
        const deck = new HydratedDeck({ items: [1], remaining: 1 })
        const random = getPrng(3)
        expect(drawWithReshuffle(deck, [], 3, random).drawn).toEqual([1])
    })
})

class TestBidder {
    bid?: number
    hasBid?: boolean
    constructor(
        readonly id: number,
        readonly playerId: string
    ) {}
    sealBid(cardId?: number) {
        this.bid = cardId
        this.hasBid = true
    }
    openBid() {
        const cardId = this.bid
        this.bid = undefined
        this.hasBid = undefined
        return cardId
    }
}

describe('bids', () => {
    it('waits once on each player with a colour still to bid, then turns every bid up', () => {
        const bidders = [new TestBidder(0, 'a'), new TestBidder(1, 'b'), new TestBidder(2, 'a')]
        const state = { activePlayerIds: ['c'] }
        expect(awaitBids(state, bidders)).toBe(true)
        expect(state.activePlayerIds).toEqual(['a', 'b'])
        for (const [index, bidder] of bidders.entries()) {
            bidder.sealBid(index === 1 ? undefined : index + 10)
        }
        expect(awaitBids(state, bidders)).toBe(false)
        expect(state.activePlayerIds).toEqual([])
        const { bids, heldBack } = openBids(bidders)
        expect(bids.map(({ bidder, cardId }) => [bidder.id, cardId])).toEqual([
            [0, 10],
            [2, 12]
        ])
        expect(heldBack.map(({ id }) => id)).toEqual([1])
        expect(awaitBids(state, bidders)).toBe(true)
    })

    it('keeps every bidder tied for the best', () => {
        const bids = [
            { id: 0, value: 4 },
            { id: 1, value: 9 },
            { id: 2, value: 9 }
        ]
        expect(strongestBidders(bids, (bid) => bid.value).map((bid) => bid.id)).toEqual([1, 2])
    })

    it('seats the winner first and the rest by bid, level ones in order from the winner', () => {
        const strengths = [[4], [], [9, 2], [9, 5], [], [4]]
        const seats = seatsByBid([0, 1, 2, 3, 4, 5], 3, (id) => strengths[id] ?? [])
        expect(seats).toEqual([3, 2, 5, 0, 4, 1])
    })
})
