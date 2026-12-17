import { describe, expect, it } from 'vitest'
import { withArticle } from './employees.js'

describe('a card named in a sentence', () => {
    it('takes the article its first sound calls for', () => {
        expect(withArticle('Waitress')).toBe('a Waitress')
        expect(withArticle('Errand Boy')).toBe('an Errand Boy')
        expect(withArticle('HR Director')).toBe('an HR Director')
    })
})
