import { describe, expect, it } from 'vitest'
import { leadingWord, privateSwatchParts } from './privateSwatchText.js'

describe('text naming privates', () => {
    const parts = privateSwatchParts([
        { name: 'C.T. Stork & Co', color: '#0080fe' },
        { name: 'Weefgoederenfabrique C.T. Stork & Co', color: '#0080fe' },
        { name: 'Beijnes', color: '#fefe66' }
    ])
    it('colours each name it holds', () => {
        expect(parts('Lowered C.T. Stork & Co to ƒ200')).toEqual([
            { text: 'Lowered ' },
            { text: 'C.T. Stork & Co', color: '#0080fe' },
            { text: ' to ƒ200' }
        ])
        expect(parts('Beijnes paid, then Beijnes closed')).toEqual([
            { text: 'Beijnes', color: '#fefe66' },
            { text: ' paid, then ' },
            { text: 'Beijnes', color: '#fefe66' },
            { text: ' closed' }
        ])
    })
    it('colours a full name once, not the short name inside it', () => {
        expect(parts('Weefgoederenfabrique C.T. Stork & Co closed')).toEqual([
            { text: 'Weefgoederenfabrique C.T. Stork & Co', color: '#0080fe' },
            { text: ' closed' }
        ])
    })
    it('leaves a name inside a longer word alone', () => {
        expect(parts('Beijnesweg')).toEqual([{ text: 'Beijnesweg' }])
    })
    it('leaves text alone where no private is coloured', () => {
        expect(privateSwatchParts([])('Bought a 2+1')).toEqual([{ text: 'Bought a 2+1' }])
        expect(privateSwatchParts([{ name: '', color: '#fefe66' }])('Bought a 2+1')).toEqual([
            { text: 'Bought a 2+1' }
        ])
    })
})

describe('a swatched name', () => {
    it('keeps its first word with the swatch', () => {
        expect(leadingWord('Koninklijke Fabriek')).toEqual(['Koninklijke', ' Fabriek'])
        expect(leadingWord('Beijnes')).toEqual(['Beijnes', ''])
    })
})
