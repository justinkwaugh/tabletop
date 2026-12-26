import { describe, expect, it } from 'vitest'
import { BOARD_SIZES } from '@tabletop/tak'
import { viewFor } from './geometry.js'
import {
    fitted,
    overlaps,
    placeToggles,
    toggleBlock,
    toggleRects,
    zoomBlock,
    type Surface
} from './toggleLayout.js'

const MAX_FIT = 1.6

function place(surface: Surface, view: ReturnType<typeof viewFor>) {
    return placeToggles(surface, view.frame, view.outline(), MAX_FIT)
}

describe('placeToggles', () => {
    // 6×6 on the points in a 1000 by 800 desktop window, where a block of seven covered the labels.
    const desktop = { width: 656, height: 564, centred: false }

    it('keeps one row in the corner where the board leaves it clear', () => {
        const phone = { width: 375, height: 500, centred: false }
        for (const view of [viewFor(6, false, 0, false, true), viewFor(6, true, 0, false, true)]) {
            expect(place(phone, view)).toEqual({
                layout: 'row',
                columns: 5,
                padBottom: 0,
                padRight: 0
            })
        }
        expect(place(desktop, viewFor(6, false, 0, true, true, true)).layout).toBe('row')
    })

    it('stands the menu over the other four where one row would not clear the zoom controls', () => {
        const narrow = { width: 320, height: 500, centred: false }
        expect(place(narrow, viewFor(6, false, 0, false, true)).layout).toBe('menu-over')
    })

    it('draws the menu alone at the right of its row, the cells before it free', () => {
        const surface = { width: 320, height: 500, centred: false }
        const [menu, row] = toggleRects(surface, 4)
        expect(menu.width).toBe(36)
        expect(menu.x + menu.width).toBe(row.x + row.width)
        expect(row.y - (menu.y + menu.height)).toBe(6)
    })

    it('centres a board in full screen in the space above the controls, where that costs it nothing', () => {
        const view = viewFor(6, false, 0, false, false)
        const iphone = { width: 374, height: 553, centred: true }
        const toggles = place(iphone, view)
        const above = Math.min(toggleBlock(iphone, toggles.columns).y, zoomBlock(iphone).y)
        expect(toggles.padBottom).toBeCloseTo(iphone.height - above)
        expect(
            fitted(iphone, view.frame, view.outline(), MAX_FIT, toggles.padBottom, 0).scale
        ).toBe(fitted(iphone, view.frame, view.outline(), MAX_FIT, 0, 0).scale)
        // Short of room, it moves up only as far as it can at the same size.
        const wide = { width: 1264, height: 684, centred: true }
        const short = place(wide, view)
        const fit = fitted(wide, view.frame, view.outline(), MAX_FIT, 0, 0)
        expect(short.padBottom).toBeCloseTo(wide.height - view.frame.height * fit.scale)
        expect(place({ ...iphone, centred: false }, view).padBottom).toBe(0)
    })

    it('runs one row along the bottom under a board seen from the side', () => {
        const toggles = place(desktop, viewFor(6, false, 0, false, true, true))
        expect(toggles.layout).toBe('row')
        expect(toggles.padRight).toBe(0)
    })

    it('stands two columns at the right of a board seen from above', () => {
        const toggles = place(desktop, viewFor(6, true, 0, false, true))
        expect(toggles.layout).toBe('columns')
    })

    it('falls back to one column where the board would shrink much more for the others', () => {
        const short = { width: 320, height: 240, centred: false }
        expect(place(short, viewFor(5, false, 0, false, true, true)).layout).toBe('column')
    })

    it('keeps every board and its labels clear of the toggles and the zoom controls', () => {
        const views = BOARD_SIZES.flatMap((size) =>
            [false, true].flatMap((flat) =>
                [false, true].flatMap((diagonal) =>
                    [false, true].flatMap((labelled) =>
                        [false, true].map((points) =>
                            viewFor(size, flat, 0, diagonal, labelled, points)
                        )
                    )
                )
            )
        )
        for (let width = 320; width <= 1600; width += 80) {
            for (let height = 260; height <= 1000; height += 60) {
                for (const centred of [false, true]) {
                    const surface = { width, height, centred }
                    for (const view of views) {
                        const toggles = place(surface, view)
                        const shown = fitted(
                            surface,
                            view.frame,
                            view.outline(),
                            MAX_FIT,
                            toggles.padBottom,
                            toggles.padRight
                        )
                        for (const block of [
                            ...toggleRects(surface, toggles.columns),
                            zoomBlock(surface)
                        ]) {
                            expect(overlaps(shown.outline, block)).toBe(false)
                        }
                    }
                }
            }
        }
    })
})

describe('overlaps', () => {
    const diamond = [
        { x: 0, y: -10 },
        { x: 10, y: 0 },
        { x: 0, y: 10 },
        { x: -10, y: 0 }
    ]

    it('tells a rectangle in the corner beside a diamond from one over its edge', () => {
        expect(overlaps(diamond, { x: 6, y: 6, width: 4, height: 4 })).toBe(false)
        expect(overlaps(diamond, { x: 4, y: 4, width: 4, height: 4 })).toBe(true)
        expect(overlaps(diamond, { x: 11, y: -2, width: 4, height: 4 })).toBe(false)
    })
})
