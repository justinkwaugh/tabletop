import { describe, expect, it } from 'vitest'
import { resolvePreferences } from '@tabletop/common'
import { KingsValleyPreferenceDefinition } from './preferences.js'

describe('preferences', () => {
    it('keeps a top-down view chosen under version 1, when it was `flatBoard`', () => {
        const resolved = resolvePreferences(KingsValleyPreferenceDefinition, {
            title: { version: 1, revision: 3, values: { flatBoard: true } }
        })
        expect(resolved.topDownView).toBe(true)
        expect(resolved).not.toHaveProperty('flatBoard')
    })

    it('leaves the top-down view off by default', () => {
        const resolved = resolvePreferences(KingsValleyPreferenceDefinition, {
            title: { version: 2, revision: 0, values: {} }
        })
        expect(resolved.topDownView).toBe(false)
    })
})
