import { afterEach, describe, expect, it, vi } from 'vitest'
import { normalizeStoredConfig } from './normalizeStoredConfig.js'

describe('normalizeStoredConfig', () => {
    afterEach(() => {
        vi.restoreAllMocks()
    })

    it('returns the config unchanged when no normalizer is registered for the title', () => {
        const config = { publicMoney: false }
        expect(normalizeStoredConfig('lowenherz', config, undefined, 'game g1')).toBe(config)
        expect(normalizeStoredConfig('lowenherz', config, () => undefined, 'game g1')).toBe(config)
        expect(normalizeStoredConfig('lowenherz', config, () => ({}), 'game g1')).toBe(config)
    })

    it('normalizes legacy config fields through the title normalizer', () => {
        const result = normalizeStoredConfig(
            'lowenherz',
            { publicMoney: false, ignored: null },
            () => ({
                normalizeConfig: (config) => ({
                    privateMoney: config.privateMoney ?? config.publicMoney === false
                })
            }),
            'game g1'
        )
        expect(result).toEqual({ privateMoney: true })
    })

    it('warns and preserves the original config when normalization throws', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
        const config = { bad: 'value' }
        const result = normalizeStoredConfig(
            'oath',
            config,
            () => ({
                normalizeConfig: () => {
                    throw new Error('corrupt config')
                }
            }),
            'game g2'
        )
        expect(result).toBe(config)
        expect(warn).toHaveBeenCalledOnce()
    })
})
