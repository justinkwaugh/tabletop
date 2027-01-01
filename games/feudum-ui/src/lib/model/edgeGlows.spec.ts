import { describe, expect, it } from 'vitest'
import { edgeGlows, EdgeGlowSize } from './edgeGlows.js'

const view = { width: 330, height: 366 }
const at = (x: number, y: number) => ({ x, y, width: 40, height: 40 })

describe('Contract, Pick framing: the view’s edge glows for what is lit past it', () => {
    it('glows on the side the target stands past, level with it', () => {
        expect(edgeGlows([at(500, 160)], view)).toEqual([{ edge: 'right', at: 180 }])
        expect(edgeGlows([at(-90, 160)], view)).toEqual([{ edge: 'left', at: 180 }])
        expect(edgeGlows([at(100, -60)], view)).toEqual([{ edge: 'top', at: 120 }])
        expect(edgeGlows([at(100, 400)], view)).toEqual([{ edge: 'bottom', at: 120 }])
    })

    it('a target past a corner glows on the side', () => {
        expect(edgeGlows([at(500, -200)], view)).toEqual([
            { edge: 'right', at: EdgeGlowSize.long / 2 }
        ])
    })

    it('nothing glows for a target any of which shows', () => {
        expect(edgeGlows([at(100, 100), at(-39, 100), at(329, 100)], view)).toEqual([])
    })

    it('one that says what is drawn of it glows on each edge that cuts that, level with its ring', () => {
        const drawn = (x: number, y: number) => ({
            ...at(x, y),
            drawn: { x: x - 10, y, width: 60, height: 60 }
        })
        expect(edgeGlows([drawn(100, 100)], view)).toEqual([])
        expect(edgeGlows([drawn(5, 100)], view)).toEqual([{ edge: 'left', at: 120 }])
        expect(edgeGlows([drawn(285, 100)], view)).toEqual([{ edge: 'right', at: 120 }])
        expect(edgeGlows([drawn(5, 320)], view).map(({ edge }) => edge)).toEqual(['left', 'bottom'])
        expect(edgeGlows([drawn(500, -20)], view).map(({ edge }) => edge)).toEqual(['right'])
    })

    it('targets close together share a glow, and ones further apart have their own', () => {
        expect(edgeGlows([at(500, 100), at(700, 140)], view)).toEqual([{ edge: 'right', at: 140 }])
        expect(edgeGlows([at(500, 60), at(700, 240)], view)).toEqual([
            { edge: 'right', at: 80 },
            { edge: 'right', at: 260 }
        ])
    })

    it('a glow stands whole in the view, in its middle where the edge is shorter', () => {
        expect(edgeGlows([at(500, 340)], view)).toEqual([
            { edge: 'right', at: view.height - EdgeGlowSize.long / 2 }
        ])
        expect(edgeGlows([at(500, 0)], { width: 330, height: 80 })).toEqual([
            { edge: 'right', at: 40 }
        ])
    })

    it('one hidden in the view glows at the edge it is said to be past', () => {
        expect(edgeGlows([{ ...at(100, 160), past: 'right' }], view)).toEqual([
            { edge: 'right', at: 180 }
        ])
    })

    it('beside guild boards it starts at their inner edge, and under them at the view’s own', () => {
        const columns = { left: { wide: 90, foot: 200 }, right: { wide: 80, foot: 200 } }
        expect(edgeGlows([at(500, 100), at(-90, 100)], view, columns)).toEqual([
            { edge: 'left', at: 120, off: 90 },
            { edge: 'right', at: 120, off: 80 }
        ])
        expect(edgeGlows([at(500, 230)], view, columns)).toEqual([
            { edge: 'right', at: 250, off: 80 }
        ])
        expect(edgeGlows([at(500, 240)], view, columns)).toEqual([{ edge: 'right', at: 260 }])
        expect(edgeGlows([at(500, 100)], view, { left: columns.left })).toEqual([
            { edge: 'right', at: 120 }
        ])
    })

    it('at the head it stands between the boards, and at the foot where they reach it', () => {
        const wide = { width: 460, height: 200 }
        const side = { wide: 80, foot: 160 }
        const columns = { left: side, right: side }
        expect(edgeGlows([at(0, -60), at(420, -60)], wide, columns)).toEqual([
            { edge: 'top', at: 135 },
            { edge: 'top', at: 325 }
        ])
        expect(edgeGlows([at(0, 300)], wide, columns)).toEqual([{ edge: 'bottom', at: 55 }])
        const deep = { ...side, foot: 190 }
        expect(edgeGlows([at(0, 300)], wide, { left: deep, right: deep })).toEqual([
            { edge: 'bottom', at: 135 }
        ])
    })

    it('a view not yet measured has no glow', () => {
        expect(edgeGlows([at(500, 0)], { width: 0, height: 0 })).toEqual([])
    })
})
