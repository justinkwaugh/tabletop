import { describe, expect, it } from 'vitest'
import { KoenigrufenConfigurator, trullRules } from './config.js'

describe('Trull house rules', () => {
    const configurator = new KoenigrufenConfigurator()

    it('greys out Sküsfang until the Emperor Trick is on', () => {
        expect(configurator.isOptionDisabled({}, 'skusfang')).toBe(true)
        expect(configurator.isOptionDisabled({ emperorTrick: true }, 'skusfang')).toBe(false)
        expect(configurator.isOptionDisabled({}, 'mondfang')).toBe(false)
    })

    it('switches Sküsfang off with the Emperor Trick', () => {
        const config = { emperorTrick: true, skusfang: true }
        configurator.updateConfig(config, { id: 'emperorTrick', value: false })
        expect(config).toEqual({ emperorTrick: false, skusfang: false })
    })

    it('counts Sküsfang only beside the Emperor Trick, and treats absent options as off', () => {
        expect(trullRules(undefined)).toEqual({
            emperorTrick: false,
            mondfang: false,
            skusfang: false
        })
        expect(trullRules({ skusfang: true, mondfang: true })).toEqual({
            emperorTrick: false,
            mondfang: true,
            skusfang: false
        })
    })
})
