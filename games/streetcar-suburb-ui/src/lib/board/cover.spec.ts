import { describe, expect, it } from 'vitest'
import { HOUSE_COLORS, TOWN } from '@tabletop/streetcar-suburb'
import { pyramidOutline, shareHidden, stackOutline, towerOutline } from './cover.js'
import { PROJECTIONS, PYRAMID_LEANS, STACK_VARIANTS } from './looks.js'
import { boardView } from './view.js'

const cell = TOWN.cellNamed('D3')

// The shares hidden of every street behind or beside a building on D3 that runs straight away from
// the viewer.
function hiddenAway(outline: { x: number; y: number }[], topDown: boolean): number[] {
    const view = boardView(topDown)
    const at = view.centre(cell)
    return TOWN.sides
        .map((_, edge) => view.edgeEnds(edge).map(({ x, y }) => ({ x: x - at.x, y: y - at.y })))
        .filter(([a, b]) => Math.abs(a.x - b.x) < 0.01)
        .map(([a, b]) => shareHidden(outline, a, b))
        .filter((share) => share > 0)
}

const town = (height: number, view: 'tilt' | 'top') =>
    hiddenAway(towerOutline(height, PROJECTIONS[view]), view === 'top')
const stacks = (height: number, view: 'tilt' | 'top') =>
    HOUSE_COLORS.flatMap((color) =>
        Array.from({ length: STACK_VARIANTS }, (_, variant) =>
            hiddenAway(stackOutline(color, height, variant, PROJECTIONS[view]), view === 'top')
        )
    )

describe('the street running straight away behind a building', () => {
    it('is hidden by half or more of three storeys or cubes, seen tilted', () => {
        for (const shares of [town(3, 'tilt'), ...stacks(3, 'tilt')]) {
            expect(shares).toHaveLength(1)
            expect(shares[0]).toBeGreaterThanOrEqual(0.5)
        }
    })

    it('is hidden by less than half of a lower one', () => {
        for (const height of [1, 2]) {
            for (const share of [...town(height, 'tilt'), ...stacks(height, 'tilt').flat()]) {
                expect(share).toBeLessThan(0.5)
            }
        }
    })

    it('is hidden by less than a third of three cubes in a pyramid', () => {
        for (const variant of PYRAMID_LEANS) {
            for (const view of ['tilt', 'top'] as const) {
                const outline = pyramidOutline(variant, PROJECTIONS[view])
                for (const share of hiddenAway(outline, view === 'top')) {
                    expect(share).toBeLessThan(1 / 3)
                }
            }
        }
    })

    it('is hidden by less than half of any, seen from above', () => {
        for (const share of [...town(3, 'top'), ...stacks(3, 'top').flat()]) {
            expect(share).toBeLessThan(0.5)
        }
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
