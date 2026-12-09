import { Bonus, Contract, Side, type HandResult } from '@tabletop/koenigrufen'
import { describe, expect, it } from 'vitest'
import { scoreBreakdown } from './scoreBreakdown.js'

const names = { name: (playerId: string) => playerId.toUpperCase() }
const seats = ['a', 'b', 'c', 'd']

function hand(fields: Partial<HandResult>): HandResult {
    return {
        contract: Contract.Rufer,
        declarerId: 'a',
        partnerId: 'b',
        declarerPoints: 30,
        made: false,
        scoreChanges: {},
        talon: [],
        discards: [],
        ...fields
    }
}

describe('the score breakdown', () => {
    it('is left out for a plain game', () => {
        expect(scoreBreakdown(hand({}), seats, names)).toBeUndefined()
    })

    it('adds the game, its Kontra and each bonus up to what each opponent pays', () => {
        const result = hand({
            gameDoubles: [{ doubles: 1 }],
            bonuses: [
                {
                    bonus: Bonus.FourKings,
                    side: Side.Defenders,
                    announced: false,
                    doubles: 0,
                    made: true,
                    points: 1
                },
                {
                    bonus: Bonus.KingUltimo,
                    side: Side.Declarer,
                    announced: false,
                    doubles: 0,
                    made: false,
                    points: -1
                }
            ],
            scoreChanges: { a: -4, b: -4, c: 4, d: 4 }
        })
        expect(scoreBreakdown(result, seats, names)).toEqual({
            lines: [
                { text: 'Declarer lost the game (Kontra)', points: -2 },
                { text: 'Defenders made Four Kings', points: -1 },
                { text: 'Declarer lost King ultimo', points: -1 }
            ],
            total: ['A & B pay each opponent 4']
        })
    })

    it('splits a negative game where only some defenders doubled', () => {
        const result = hand({
            contract: Contract.Piccolo,
            partnerId: undefined,
            declarerTricks: 2,
            gameDoubles: [{ defenderId: 'c', doubles: 1 }],
            scoreChanges: { a: -8, b: 2, c: 4, d: 2 }
        })
        expect(scoreBreakdown(result, seats, names)).toEqual({
            lines: [
                { text: 'Declarer lost the game against the others', points: -2 },
                { text: 'Declarer lost the game against C (Kontra)', points: -4 }
            ],
            total: ['A pays B 2', 'A pays C 4', 'A pays D 2']
        })
    })

    it('lists Trischaken’s payments once 36 or more, or no trick, counted', () => {
        const result = hand({
            contract: Contract.Trischaken,
            partnerId: undefined,
            playerPoints: { a: 40, b: 20, c: 10, d: 0 },
            playerTricks: { a: 6, b: 4, c: 2, d: 0 },
            scoreChanges: { a: -9, b: -3, c: 1, d: 11 }
        })
        expect(scoreBreakdown(result, seats, names)).toEqual({
            lines: [
                { text: 'Most card points: A pays C 1, B pays D 1' },
                { text: 'A took 36 or more: pays 2 to each other player' },
                { text: 'D took no trick: paid 2 by each other player' }
            ],
            total: ['A -9 · B -3 · C +1 · D +11']
        })
    })

    it('is left out of a Trischaken with only the usual payment', () => {
        const result = hand({
            contract: Contract.Trischaken,
            partnerId: undefined,
            playerPoints: { a: 30, b: 20, c: 10, d: 10 },
            playerTricks: { a: 4, b: 4, c: 2, d: 2 },
            scoreChanges: { a: -1, b: -1, c: 1, d: 1 }
        })
        expect(scoreBreakdown(result, seats, names)).toBeUndefined()
    })
})
