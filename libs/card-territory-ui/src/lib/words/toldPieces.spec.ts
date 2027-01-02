import { describe, expect, it } from 'vitest'
import { say, wordsOf } from './phrase.js'
import { type ToldBit, toldPieces } from './toldPieces.js'

const pyramid = { pieceId: 4, words: 'a small pyramid' }
const added = { step: say`added ${pyramid} on Strength`, coins: [] }
const shown = (bit: ToldBit) =>
    bit.kind === 'words' ? wordsOf(bit.phrase) : bit.kind === 'name' ? `*${bit.words}*` : '(coin)'
const told = (pieces: ToldBit[][]) => pieces.map((piece) => piece.map(shown).join('')).join('|')

describe('a turn told in a sentence', () => {
    it('joins its steps, and may break between them but not by a picture', () => {
        const played = { step: 'activated Strength', coins: ['cup' as const] }
        const pieces = toldPieces('Alice A', {
            factionId: 0,
            steps: [played, added, added],
            shortened: false
        })
        expect(told(pieces)).toBe(
            '*Alice A* (coin)activated Strength,|then added a small pyramid|on Strength,|then added a small pyramid|on Strength'
        )
        expect(pieces[1]).toEqual([{ kind: 'words', phrase: ['then added ', pyramid] }])
    })

    it('marks where a long one is cut short', () => {
        const steps = ['one', 'four', 'five'].map((step) => ({ step, coins: [] }))
        expect(told(toldPieces('Bob', { factionId: 1, steps, shortened: true }))).toBe(
            '*Bob* one …|then four,|then five'
        )
    })

    it('is one step alone with no comma', () => {
        const steps = [{ step: 'passed', coins: [] }]
        expect(told(toldPieces('Bob', { factionId: 1, steps, shortened: false }))).toBe(
            '*Bob* passed'
        )
    })
})
