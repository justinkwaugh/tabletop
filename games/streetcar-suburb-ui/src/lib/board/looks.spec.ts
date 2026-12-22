import { describe, expect, it } from 'vitest'
import {
    abstractLooks,
    boardLook,
    LOOK_STYLES,
    LOOK_VIEWS,
    lookSheetOf,
    townLooks
} from './looks.js'
import { LOOK_URLS } from './lookUrls.js'
import { LOOK_SHEETS } from './pieceLooks.js'

describe('the looks', () => {
    it('has every house, settled or not, and every building on each view of the town', () => {
        for (const view of LOOK_VIEWS) {
            const sheet = LOOK_SHEETS[lookSheetOf('town', view)]
            expect(sheet).toBeDefined()
            for (const look of townLooks()) expect(sheet.looks[look], look).toBeDefined()
        }
    })

    it('has every disc, stack, cube and shadow on each view of the abstract set', () => {
        for (const view of LOOK_VIEWS) {
            const sheet = LOOK_SHEETS[lookSheetOf('abstract', view)]
            expect(sheet).toBeDefined()
            for (const look of abstractLooks()) expect(sheet.looks[look], look).toBeDefined()
        }
    })

    it('has the ground for each style and view', () => {
        for (const style of LOOK_STYLES)
            for (const view of LOOK_VIEWS) expect(LOOK_URLS[boardLook(style, view)]).toBeDefined()
    })
})
