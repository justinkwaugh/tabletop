import { describe, expect, it } from 'vitest'
import { Color } from '@tabletop/common'
import { BOARD_STYLES, Layout } from '@tabletop/kings-valley'
import {
    boardTopLook,
    headingsOf,
    KNOCK_TIPS,
    lookSheetOf,
    pieceLook,
    PIECE_SETS,
    tippedLook,
    tipSheetOf
} from './looks.js'
import { LOOK_URLS } from './lookUrls.js'
import { LOOK_SHEETS } from './pieceLooks.js'
import { boardView } from './view.js'

describe('looks', () => {
    it('has each king tipped every way a knock tips him, at every heading he faces, on its sheet of tips', () => {
        for (const set of PIECE_SETS) {
            const looks = LOOK_SHEETS[tipSheetOf(set)].looks
            for (const side of [Color.White, Color.Black] as const) {
                for (const heading of headingsOf(set)) {
                    for (const tip of KNOCK_TIPS) {
                        expect(looks[tippedLook(side, heading, tip)]).toBeDefined()
                    }
                }
            }
        }
    })

    it('has every piece at every heading of its set, standing and lying flat', () => {
        for (const set of PIECE_SETS) {
            for (const flat of [false, true]) {
                const looks = LOOK_SHEETS[lookSheetOf(set, flat)].looks
                for (const side of [Color.White, Color.Black] as const) {
                    for (const heading of headingsOf(set)) {
                        expect(looks[pieceLook(side, 0, flat, heading)]).toBeDefined()
                    }
                }
            }
        }
    })

    it('has a picture of every board in every view, its own for the hex Trident turned round', () => {
        for (const layout of Object.values(Layout)) {
            for (const style of BOARD_STYLES) {
                for (const flat of [false, true]) {
                    for (const turned of [false, true]) {
                        for (const upright of layout === Layout.Hex ? [false, true] : [false]) {
                            const view = boardView(layout, flat, turned, upright, style)
                            const look = boardTopLook(view, style, LOOK_URLS)
                            expect(LOOK_URLS[look]).toBeDefined()
                            const ownTurned = layout === Layout.Hex && style === 'trident' && turned
                            expect(look.includes('-turned')).toBe(ownTurned)
                        }
                    }
                }
            }
        }
    })
})
