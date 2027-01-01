import { describe, expect, it } from 'vitest'
import { listed, partsOf, say, wordsOf } from './phrase.js'

const small = { pieceId: 1, words: 'their small pyramid' }
const bobs = { pieceId: 20, words: 'medium pyramid', whose: "Bob's" }

describe('phrases', () => {
    it('keep the pyramids they name apart from their words', () => {
        expect(partsOf(say`moved ${small}${' to The Fool'}`)).toEqual([
            'moved ',
            small,
            ' to The Fool'
        ])
    })

    it('nest, and read as words', () => {
        const step = say`destroyed ${bobs}; ${say`moved ${small}`}`
        expect(wordsOf(step)).toBe("destroyed Bob's medium pyramid; moved their small pyramid")
        expect(wordsOf(say`built ${{ cardId: 3, words: 'Four of Stars' }}`)).toBe(
            'built Four of Stars'
        )
        expect(wordsOf('passed')).toBe('passed')
    })

    it('list as andList does', () => {
        expect(wordsOf(listed([]))).toBe('')
        expect(wordsOf(listed(['A']))).toBe('A')
        expect(wordsOf(listed(['A', 'B']))).toBe('A and B')
        expect(wordsOf(listed(['A', small, 'C']))).toBe('A, their small pyramid, and C')
    })
})
