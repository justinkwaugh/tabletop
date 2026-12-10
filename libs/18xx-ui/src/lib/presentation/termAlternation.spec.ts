import { describe, expect, it } from 'vitest'
import { termAlternation } from './termAlternation.js'

describe('a term alternation', () => {
    it('tries longer terms first and escapes regex syntax', () => {
        expect(termAlternation(['C.T. Stork', 'Weefgoederenfabrique C.T. Stork', '2+'])).toBe(
            'Weefgoederenfabrique C\\.T\\. Stork|C\\.T\\. Stork|2\\+'
        )
    })
    it('leaves out empty terms', () => {
        expect(termAlternation(['', 'Beijnes'])).toBe('Beijnes')
    })
})
