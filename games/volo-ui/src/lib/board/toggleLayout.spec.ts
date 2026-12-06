import { describe, expect, it } from 'vitest'
import { POINTS } from '@tabletop/volo'
import { boardNotation } from './coordinates.js'
import { viewOf } from './geometry.js'
import {
    boardOutline,
    fitted,
    overlaps,
    placeToggles,
    toggleBlock,
    zoomBlock,
    type Surface
} from './toggleLayout.js'

const MAX_FIT = 2.5

function setup(flat: boolean, turned: boolean, labelled: boolean) {
    const view = viewOf(flat, turned)
    const labels = labelled ? boardNotation(POINTS, view).labels.map((label) => label.at) : []
    return { frame: view.frame(), outline: boardOutline(view, labels) }
}

function place(surface: Surface, flat = false, turned = false, labelled = true) {
    const { frame, outline } = setup(flat, turned, labelled)
    return placeToggles(surface, frame, outline, MAX_FIT)
}

describe('placeToggles', () => {
    it('keeps the row in the corner beside a wide desktop board', () => {
        expect(place({ width: 980, height: 730, centred: false })).toEqual({
            layout: 'row',
            columns: 4,
            padRight: 0,
            padBottom: 0
        })
    })

    it('keeps room below a phone board for the row, the board as large as before', () => {
        const phone = { width: 343, height: 407, centred: false }
        const toggles = place(phone)
        expect(toggles.layout).toBe('row')
        const { frame, outline } = setup(false, false, true)
        const before = fitted(phone, frame, outline, MAX_FIT, 0, 0).scale
        const after = fitted(phone, frame, outline, MAX_FIT, toggles.padBottom, 0).scale
        expect(after).toBeCloseTo(before)
    })

    it('keeps every view and its labels clear of the toggles and the zoom controls', () => {
        const surfaces: Surface[] = [
            { width: 343, height: 407, centred: false },
            { width: 330, height: 560, centred: false },
            { width: 420, height: 330, centred: false },
            { width: 656, height: 552, centred: false },
            { width: 1000, height: 700, centred: true }
        ]
        for (const surface of surfaces) {
            for (const flat of [false, true]) {
                for (const turned of [false, true]) {
                    for (const labelled of [false, true]) {
                        const { frame, outline } = setup(flat, turned, labelled)
                        const toggles = placeToggles(surface, frame, outline, MAX_FIT)
                        const shown = fitted(
                            surface,
                            frame,
                            outline,
                            MAX_FIT,
                            toggles.padBottom,
                            toggles.padRight
                        ).outline
                        expect(overlaps(shown, toggleBlock(surface, toggles.columns))).toBe(false)
                        expect(overlaps(shown, zoomBlock(surface))).toBe(false)
                    }
                }
            }
        }
    })
})
