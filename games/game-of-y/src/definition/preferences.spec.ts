import { describe, expect, it } from 'vitest'
import { resolvePreferences } from '@tabletop/common'
import { YPreferenceDefinition } from './preferences.js'

describe('preferences', () => {
    it('keeps a top-down view chosen under version 1, when it was `flatBoard`', () => {
        const resolved = resolvePreferences(YPreferenceDefinition, {
            title: { version: 1, revision: 3, values: { flatBoard: false } }
        })
        expect(resolved.topDownView).toBe(false)
        expect(resolved).not.toHaveProperty('flatBoard')
    })

    it('shows the top-down view on by default', () => {
        const resolved = resolvePreferences(YPreferenceDefinition, {
            title: { version: 2, revision: 0, values: {} }
        })
        expect(resolved.topDownView).toBe(true)
    })
})
