import { describe, expect, it } from 'vitest'
import { allPieceLooks, boardLook, LOOK_VIEWS } from './looks.js'
import { LOOK_URLS } from './lookUrls.js'
import { LOOK_SHEETS } from './pieceLooks.js'

describe('the town looks', () => {
    it('has every house, settled or not, and every building on each view sheet', () => {
        for (const view of LOOK_VIEWS) {
            const sheet = LOOK_SHEETS[view]
            expect(sheet).toBeDefined()
            for (const look of allPieceLooks()) expect(sheet.looks[look], look).toBeDefined()
        }
    })

    it('has the ground for each style and view', () => {
        for (const style of ['town', 'abstract'] as const)
            for (const view of LOOK_VIEWS) expect(LOOK_URLS[boardLook(style, view)]).toBeDefined()
    })
})
