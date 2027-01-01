import type { BoundingBox } from '@tabletop/common'
import { describe, expect, it } from 'vitest'
import { spaceTarget, type BoardTarget } from './boardOffer.js'
import { TabMargin, tabNudges, type CostTabPlace } from './tabNudge.js'

/** A phone's view of the table at half a px to the board unit: 660 by 976 units from (100, 0). */
const view = { x: 100, y: 0, width: 660, height: 976, scale: 0.5 }
const Margin = TabMargin / view.scale
const Left = spaceTarget('space.forest.1')
const Right = spaceTarget('space.forest.2')

/** A tab 188 by 68 over a ring of 82. */
function tabOver(
    target: BoardTarget,
    x: number,
    y: number,
    others: readonly BoundingBox[] = []
): CostTabPlace {
    const box = { x: x - 94, y: y - 41 - 7 - 68, width: 188, height: 68 }
    return {
        target,
        box,
        press: { ...box, y: box.y - 10, height: 88 },
        ring: { x: x - 41, y: y - 41, width: 82, height: 82 },
        others
    }
}

const nudgesOf = (...tabs: CostTabPlace[]) => Object.fromEntries(tabNudges(tabs, view))

describe('Contract, Pick conventions: a half-seen space’s cost tab stands whole in the view', () => {
    it('comes in from either side by the least that shows it whole, its margin kept', () => {
        expect(nudgesOf(tabOver(Left, 90, 400), tabOver(Right, 780, 400))).toEqual({
            [Left]: 100 + Margin + 94 - 90,
            [Right]: 760 - Margin - 94 - 780
        })
    })

    it('never comes down onto its ring: one the view’s top cuts keeps its place', () => {
        expect(nudgesOf(tabOver(Left, 400, 60))).toEqual({ [Left]: 0 })
    })

    it('moves none that is whole over its ring', () => {
        expect(nudgesOf(tabOver(Left, 400, 400))).toEqual({ [Left]: 0 })
    })

    it('leaves alone one whose space is wholly past the view, the least part of its ring aside', () => {
        expect(nudgesOf(tabOver(Left, 59, 400), tabOver(Right, 801, 400))).toEqual({})
        expect(Object.keys(nudgesOf(tabOver(Left, 60, 400), tabOver(Right, 800, 400)))).toEqual([
            Left,
            Right
        ])
    })

    it('slides back over its ring as fast as the table brings it in, and no faster', () => {
        const xs = Array.from({ length: 160 }, (_, step) => 61 + step)
        const drawn = xs.map((x) => x + (nudgesOf(tabOver(Left, x, 400))[Left] ?? NaN))
        expect(drawn[0]).toBe(100 + Margin + 94)
        expect(drawn.at(-1)).toBe(xs.at(-1))
        for (const [index, at] of drawn.slice(1).entries()) {
            expect(at - drawn[index]).toBeGreaterThanOrEqual(0)
            expect(at - drawn[index]).toBeLessThanOrEqual(1)
        }
    })

    it('keeps its place where it would cover what else can be pressed', () => {
        const ring = { x: 230, y: 300, width: 82, height: 82 }
        expect(nudgesOf(tabOver(Left, 90, 400, [ring]))).toEqual({})
        expect(nudgesOf(tabOver(Left, 90, 400, [{ ...ring, x: 420 }]))).not.toEqual({})
    })

    it('one that goes down as it goes across is judged where it then stands', () => {
        const under = { x: 104, y: 380, width: 40, height: 20 }
        const dropped = (down: number | undefined) =>
            nudgesOf({ ...tabOver(Left, 90, 400, [under]), dropAt: () => down })
        expect(dropped(0)).not.toEqual({})
        expect(dropped(60)).toEqual({})
        expect(dropped(undefined)).toEqual({})
    })

    it('keeps its place where it would read as another space’s', () => {
        const near = tabOver(Right, 240, 400)
        expect(nudgesOf(tabOver(Left, 90, 400), { ...near, box: { ...near.box, y: 460 } })).toEqual(
            { [Right]: 0 }
        )
    })

    it('two that would come to one place: the second keeps its own', () => {
        expect(Object.keys(nudgesOf(tabOver(Left, 90, 400), tabOver(Right, 80, 440)))).toEqual([
            Left
        ])
    })

    it('keeps its place where it would stand on the zoom row', () => {
        expect(nudgesOf(tabOver(Left, 90, 1000))).toEqual({})
        expect(nudgesOf(tabOver(Right, 780, 1000))).not.toEqual({})
    })
})
