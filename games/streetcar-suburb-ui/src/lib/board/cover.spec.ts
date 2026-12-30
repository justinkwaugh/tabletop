import { describe, expect, it } from 'vitest'
import { HOUSE_COLORS, TOWN } from '@tabletop/streetcar-suburb'
import { pyramidOutline, shareHidden, stackOutline, towerOutline } from './cover.js'
import { PROJECTIONS, PYRAMID_LEANS, STACK_VARIANTS } from './looks.js'
import { boardView } from './view.js'

const cell = TOWN.cellNamed('D3')

// The largest share a building on D3 hides of any street in the tilted view, running straight away from the viewer or
// slanting.
function mostHidden(outline: { x: number; y: number }[]) {
    const view = boardView(false)
    const at = view.centre(cell)
    const shares = TOWN.sides.map((_, edge) => {
        const [a, b] = view.edgeEnds(edge).map(({ x, y }) => ({ x: x - at.x, y: y - at.y }))
        return { away: Math.abs(a.x - b.x) < 0.01, share: shareHidden(outline, a, b) }
    })
    const most = (away: boolean) =>
        Math.max(...shares.filter((street) => street.away === away).map(({ share }) => share))
    return { away: most(true), any: Math.max(most(true), most(false)) }
}

const town = (height: number) => mostHidden(towerOutline(height, PROJECTIONS.tilt))
const stacks = (height: number) =>
    HOUSE_COLORS.flatMap((color) =>
        Array.from({ length: STACK_VARIANTS }, (_, variant) =>
            mostHidden(stackOutline(color, height, variant, PROJECTIONS.tilt))
        )
    )

describe('the streets behind a building', () => {
    it('are hidden by little over a third where they run straight away, seen tilted', () => {
        for (const height of [1, 2, 3]) {
            for (const { away } of [town(height), ...stacks(height)]) {
                expect(away).toBeLessThan(0.36)
            }
        }
    })

    // Board.svelte shows lines through a building that hides a quarter, and the view menu offers it
    // only where one does.
    it('are hidden by a quarter or more of two storeys or three cubes one on another', () => {
        for (const { any } of [town(2), town(3), ...stacks(3)]) {
            expect(any).toBeGreaterThanOrEqual(0.25)
        }
    })

    it('are hidden by less of lower ones, and of cubes in a pyramid', () => {
        const pyramids = PYRAMID_LEANS.map((variant) =>
            mostHidden(pyramidOutline(variant, PROJECTIONS.tilt))
        )
        const low = [town(1), ...stacks(1), ...stacks(2), ...pyramids]
        for (const { any } of low) expect(any).toBeLessThan(0.25)
    })
})

describe('shareHidden', () => {
    const square = [
        { x: 0, y: 0 },
        { x: 10, y: 0 },
        { x: 10, y: 10 },
        { x: 0, y: 10 }
    ]

    it('measures a stretch passing through with both ends outside', () => {
        expect(shareHidden(square, { x: -5, y: 5 }, { x: 15, y: 5 })).toBeCloseTo(0.5)
    })

    it('finds nothing of a slanting stretch that passes a corner by', () => {
        expect(shareHidden(square, { x: -8, y: 4 }, { x: 4, y: -8 })).toBe(0)
    })
})
