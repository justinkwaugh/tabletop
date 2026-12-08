import { PreferenceError, changePreferences, resolvePreferences } from '@tabletop/common'
import { Compile } from 'typebox/compile'
import { describe, expect, it } from 'vitest'
import { PrairieInfo } from './info.js'
import {
    BOARD_LOOKS,
    DEFAULT_BOARD_LOOK,
    PrairiePreferenceDefinition,
    PrairiePreferences
} from './preferences.js'

const UNSAVED = { version: 1, revision: 0, values: {} }
const preferences = Compile(PrairiePreferences)

describe('PrairiePreferences', () => {
    it('is the board look alone, atlas or classic', () => {
        expect(BOARD_LOOKS).toEqual(['atlas', 'classic'])
        for (const boardLook of BOARD_LOOKS) {
            expect(preferences.Check({ boardLook })).toBe(true)
        }
        expect(preferences.Check({ boardLook: 'engraved' })).toBe(false)
        expect(preferences.Check({})).toBe(false)
        expect(preferences.Check({ boardLook: 'atlas', zoom: 2 })).toBe(false)
    })

    it('defaults every account to the one default look, at schema version 1, with no family', () => {
        expect(BOARD_LOOKS).toContain(DEFAULT_BOARD_LOOK)
        expect(PrairiePreferenceDefinition.title).toMatchObject({
            defaults: { boardLook: DEFAULT_BOARD_LOOK },
            version: 1
        })
        expect(PrairiePreferenceDefinition).not.toHaveProperty('family')
        expect(resolvePreferences(PrairiePreferenceDefinition, { title: UNSAVED })).toEqual({
            boardLook: DEFAULT_BOARD_LOOK
        })
    })

    it('starts every account on the classic board', () => {
        expect(DEFAULT_BOARD_LOOK).toBe('classic')
    })

    it('keeps a saved look, and refuses a look it does not know', () => {
        const title = PrairiePreferenceDefinition.title
        for (const boardLook of BOARD_LOOKS) {
            const saved = changePreferences(title, UNSAVED, {
                scope: 'title',
                version: 1,
                set: { boardLook },
                unset: []
            })
            expect(resolvePreferences(PrairiePreferenceDefinition, { title: saved })).toEqual({
                boardLook
            })
        }
        expect(() =>
            changePreferences(title, UNSAVED, {
                scope: 'title',
                version: 1,
                set: { boardLook: 'engraved' },
                unset: []
            })
        ).toThrow(PreferenceError)
    })

    it('is the title’s published preference descriptor', () => {
        expect(PrairieInfo.preferences).toBe(PrairiePreferenceDefinition)
    })
})
