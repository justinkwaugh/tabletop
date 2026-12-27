import { describe, expect, it } from 'vitest'
import { tableOptions } from '@tabletop/common'
import { MexicaConfigurator, neutralTemplesFromConfig } from './config.js'

describe('Mexica config', () => {
    it('defaults neutral temples on, reads a setting and rejects anything else', () => {
        expect(neutralTemplesFromConfig({})).toBe(true)
        expect(neutralTemplesFromConfig({ neutralTemples: false })).toBe(false)
        expect(() => neutralTemplesFromConfig({ neutralTemples: 'yes' })).toThrow()
    })

    it('offers neutral temples to two players only', () => {
        const { options } = new MexicaConfigurator()
        expect([2, 3, 4].map((count) => tableOptions(options, {}, [count]).offered.length)).toEqual(
            [1, 0, 0]
        )
    })
})
