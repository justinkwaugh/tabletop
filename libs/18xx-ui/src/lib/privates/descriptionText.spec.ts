import { describe, expect, it } from 'vitest'
import { descriptionIntro, descriptionParagraphs, plainDescription } from './descriptionText.js'

describe('a private’s description', () => {
    const description = '**Blocks Gouda.**\n\nIts owner may lay a tile there.'
    it('reads its bold opening apart from the rest', () => {
        expect(descriptionParagraphs(description)).toEqual([
            { text: 'Blocks Gouda.', intro: true },
            { text: 'Its owner may lay a tile there.', intro: false }
        ])
        expect(descriptionIntro(description)).toBe('Blocks Gouda.')
        expect(descriptionIntro('Its owner may lay a tile there.')).toBeUndefined()
    })
    it('reads as one plain line', () => {
        expect(plainDescription(description)).toBe('Blocks Gouda. Its owner may lay a tile there.')
    })
})
