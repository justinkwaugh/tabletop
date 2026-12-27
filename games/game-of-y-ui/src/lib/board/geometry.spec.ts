import { describe, expect, it } from 'vitest'
import { BoardShape } from '@tabletop/game-of-y'
import { boardView, PERSPECTIVE_DISTANCE, planOf, riseOf, TILT } from './geometry.js'

const SHAPES = Object.values(BoardShape)

describe('the board in perspective', () => {
    it('shows the top-down view straight down, every mark at its own size', () => {
        for (const shape of SHAPES) {
            const view = boardView(shape, true)
            expect(view.distance).toBe(Infinity)
            for (const point of view.points) {
                const plan = planOf(shape, point)
                expect(view.center(point)).toMatchObject({ x: plan.x, y: plan.y })
                expect(view.scaleAt(plan.y)).toBe(1)
            }
        }
    })

    it('keeps the middle of the tilted board where the straight projection had it', () => {
        const view = boardView(BoardShape.Kadon, false)
        expect(view.distance).toBe(PERSPECTIVE_DISTANCE)
        expect(view.project({ x: 0, y: 0 })).toMatchObject({ x: 0, y: 0 })
        expect(view.scaleAt(0)).toBe(1)
    })

    it('draws far points smaller and near ones larger, on the lines from the eye', () => {
        const rise = riseOf(TILT)
        for (const shape of SHAPES) {
            const view = boardView(shape, false)
            for (const point of view.points) {
                const plan = planOf(shape, point)
                const at = view.center(point)
                const scale = PERSPECTIVE_DISTANCE / (PERSPECTIVE_DISTANCE - plan.y * rise)
                // The straight projection, enlarged by the point's nearness.
                expect(at.x).toBeCloseTo(plan.x * scale, 9)
                expect(at.y).toBeCloseTo(plan.y * TILT * scale, 9)
                // Up the screen is further off.
                expect(scale < 1).toBe(at.y < 0)
            }
        }
    })

    it('finds the scale of a mark from where it shows, for stones and their targets', () => {
        for (const shape of SHAPES) {
            const view = boardView(shape, false)
            for (const point of view.points) {
                const plan = planOf(shape, point)
                const at = view.center(point)
                const scale = PERSPECTIVE_DISTANCE / (PERSPECTIVE_DISTANCE - plan.y * riseOf(TILT))
                expect(view.scaleAt(at.y)).toBeCloseTo(scale, 9)
            }
        }
    })

    it('shows Kadon’s far rim about 93.5% as wide as its near one', () => {
        const view = boardView(BoardShape.Kadon, false)
        const { y, height } = view.woodBox
        expect(view.scaleAt(y) / view.scaleAt(y + height)).toBeCloseTo(0.935, 2)
    })

    it('moves a loose stone in plan, so it leans the same way in both views', () => {
        const shape = BoardShape.Kadon
        const point = 'E5'
        const plan = planOf(shape, point)
        const offset = { x: 6, y: -8 }
        const flat = boardView(shape, true).project({ x: plan.x + offset.x, y: plan.y + offset.y })
        expect(flat).toMatchObject({ x: plan.x + offset.x, y: plan.y + offset.y })
        const tilted = boardView(shape, false)
        const leaned = tilted.project({ x: plan.x + offset.x, y: plan.y + offset.y })
        const resting = tilted.center(point)
        expect(Math.sign(leaned.x - resting.x)).toBe(Math.sign(offset.x))
        expect(Math.sign(leaned.y - resting.y)).toBe(Math.sign(offset.y))
    })
})
