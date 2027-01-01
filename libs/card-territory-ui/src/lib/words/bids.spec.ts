import { describe, expect, it } from 'vitest'
import { KING, minorCard, QUEEN, Suit, tarotCardName } from '@tabletop/card-territory'
import { bidAgainWords, bidsShownWords, lastBidWords, ownBidWords } from './bids.js'

const king = minorCard(Suit.Cups, KING)
const otherKing = minorCard(Suit.Rods, KING)
const queen = minorCard(Suit.Cups, QUEEN)
const nameOf = (factionId: number) => ['Ann', 'Bob', 'Cy'][factionId] ?? ''
const tie = {
    bids: [
        { factionId: 0, cardId: king },
        { factionId: 1, cardId: otherKing }
    ],
    tied: [0, 1]
}

describe('words for sealed bids', () => {
    it('tells the bids with the turn order, or that they are bid again', () => {
        expect(bidsShownWords({ ...tie, seats: [1, 0] }, nameOf)).toBe(
            `Bids: Ann ${tarotCardName(king)}, Bob ${tarotCardName(otherKing)}; turn order: Bob, Ann`
        )
        expect(bidsShownWords(tie, nameOf)).toContain('Bids tied (Ann')
        expect(bidsShownWords({ bids: [] }, nameOf)).toBe('Everyone held back: bid again')
        expect(bidsShownWords({ bids: [], seats: [0, 1] }, nameOf)).toBe(
            'Nobody could bid; turn order: Ann, Bob'
        )
    })

    it("tells a player each of their colours' bids once in", () => {
        expect(ownBidWords([{}, {}])).toBeUndefined()
        expect(ownBidWords([{ hasBid: true }])).toBe('You held back')
        expect(ownBidWords([{ hasBid: true, bid: king }, {}])).toBe(
            `You bid ${tarotCardName(king)}`
        )
        expect(
            ownBidWords([
                { hasBid: true, bid: king },
                { hasBid: true, bid: queen }
            ])
        ).toBe(`You bid ${tarotCardName(king)} and ${tarotCardName(queen)}`)
    })

    it('names the tie from where the player sits', () => {
        expect(bidAgainWords(tie, [0], nameOf)).toBe('Tied with Bob')
        expect(bidAgainWords(tie, [2], nameOf)).toBe('Ann and Bob tied')
        expect(bidAgainWords(tie, [0, 1], nameOf)).toBe('Bids tied')
        expect(bidAgainWords({ bids: tie.bids }, [0], nameOf)).toBe('Bids tied')
        expect(bidAgainWords({ bids: [] }, [0], nameOf)).toBe('Everyone held back')
    })

    it('keeps the last bid of each colour over a tie', () => {
        const rebid = { bids: [{ factionId: 0, cardId: queen }], seats: [0, 1, 2] }
        const words = lastBidWords([tie, rebid], [0, 1, 2])
        expect([...words.values()]).toEqual([
            `Bid ${tarotCardName(queen)}`,
            `Bid ${tarotCardName(otherKing)}`,
            'Held back'
        ])
    })
})
