import { describe, expect, it } from 'vitest'
import { resolvePreferences } from '@tabletop/common'
import { PontePreferenceDefinition } from './preferences.js'

describe('preferences', () => {
    it('keeps a top-down view chosen under version 1, when it was `flat`', () => {
        const resolved = resolvePreferences(PontePreferenceDefinition, {
            title: { version: 1, revision: 3, values: { flat: true } }
        })
        expect(resolved.topDownView).toBe(true)
        expect(resolved).not.toHaveProperty('flat')
    })

    it('leaves the top-down view off by default', () => {
        const resolved = resolvePreferences(PontePreferenceDefinition, {
            title: { version: 2, revision: 0, values: {} }
        })
        expect(resolved.topDownView).toBe(false)
    })
})
