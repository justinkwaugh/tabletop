import { describe, expect, it } from 'vitest'
import {
    BoardView,
    FRAMED_STONES,
    POINTS_MARGIN,
    STACK_STEP,
    TILT,
    labelFontSize,
    viewFor
} from './geometry.js'
import { pieceTop, standingHeight } from './stackLayout.js'

// The board seen from the near side in a straight projection, as from infinitely far: for what the
// layout does whatever the perspective.
function straight(size: number, diagonal: boolean, points = false): BoardView {
    return new BoardView(size, TILT, 0, diagonal, true, points)
}

describe('the board frame', () => {
    const view = viewFor(6, false, 0, false, true)
    const farRow = view.center({ col: 2, row: 5 }).y
    const top = (stones: number, stance: 'flat' | 'capstone') =>
        pieceTop(
            view,
            farRow,
            (stones - 1) * STACK_STEP,
            stance,
            standingHeight(6, 1, stance, true)
        )

    it('keeps room for a framed stack with a capstone on the far row', () => {
        expect(view.raiseFor([top(FRAMED_STONES + 1, 'capstone')])).toBe(0)
    })

    it('rises over a taller stack on the far row, as far as it stands out', () => {
        const tall = top(12, 'flat')
        const raise = view.raiseFor([tall])
        expect(raise).toBeGreaterThan(0)
        expect(view.raised(raise).y).toBeLessThan(tall)
        expect(view.raised(raise).height).toBe(view.frame.height + raise)
    })

    it('stays put with nothing standing out, and rises over a point above it', () => {
        expect(view.raiseFor([])).toBe(0)
        expect(view.raiseFor([view.frame.y - 40])).toBeGreaterThan(40)
    })
})

describe('coordinate labels', () => {
    it('grow on the board as it is shown smaller, within their range', () => {
        expect(labelFontSize(1)).toBe(16)
        expect(labelFontSize(0.5)).toBe(22)
        expect(labelFontSize(0.1)).toBe(30)
    })
})

describe('the board seen corner on', () => {
    const square = viewFor(6, false, 0, false, true)
    const corner = viewFor(6, false, 0, true, true)

    it('turns the board an eighth, so a space and the one behind it are no longer in line', () => {
        const a1 = corner.center({ col: 0, row: 0 })
        const a2 = corner.center({ col: 0, row: 1 })
        const plan = (coords: { col: number; row: number }) => corner.plan(coords)
        expect(Math.abs(plan({ col: 0, row: 1 }).x - plan({ col: 0, row: 0 }).x)).toBeCloseTo(
            100 * Math.SQRT1_2
        )
        expect(a2.y).toBeLessThan(a1.y)
        // The two corners on the diagonal through A1 lie straight up the screen from each other.
        expect(corner.center({ col: 5, row: 5 }).x).toBeCloseTo(a1.x)
    })

    it('frames the diamond wider than the square board', () => {
        expect(corner.frame.width).toBeGreaterThan(square.frame.width * 1.3)
    })

    it("names every line once, past its near end on the diamond's two near edges", () => {
        expect(corner.labels.map((label) => label.text).sort()).toEqual(
            ['A', 'B', 'C', 'D', 'E', 'F', '1', '2', '3', '4', '5', '6'].sort()
        )
        // The near half of the diamond lies below its centre.
        for (const label of corner.labels) expect(label.at.y).toBeGreaterThan(0)
    })

    it('stays square seen straight down', () => {
        expect(viewFor(6, true, 0, true, true).diagonal).toBe(false)
    })
})

describe('the board played on the points', () => {
    const squares = viewFor(6, false, 0, false, true)
    const points = viewFor(6, false, 0, false, true, true)

    it('stands each stone where a square of the larger board has it, 100 apart', () => {
        expect(points.plan({ col: 0, row: 0 })).toEqual(squares.plan({ col: 0, row: 0 }))
        expect(points.plan({ col: 5, row: 5 })).toEqual(squares.plan({ col: 5, row: 5 }))
    })

    it('draws a grid a square smaller on a smaller board, framed as the squares board', () => {
        const [flatSquares, flatPoints] = [straight(6, false), straight(6, false, true)]
        expect(points.gridHalf).toBe(250)
        expect(points.half).toBe(250 + POINTS_MARGIN)
        expect(points.half).toBeLessThan(squares.half)
        expect(points.frameHalf).toBe(squares.half)
        expect(flatPoints.frame).toEqual(flatSquares.frame)
    })

    it('sets the labels as far past its edge as on the squares, not past the larger board', () => {
        const [squares, points] = [straight(6, false), straight(6, false, true)]
        const left = (view: typeof squares) =>
            Math.max(...view.labels.filter((label) => /\d/.test(label.text)).map((l) => l.at.x))
        const below = (view: typeof squares) =>
            Math.min(...view.labels.filter((label) => /[A-Z]/.test(label.text)).map((l) => l.at.y))
        expect(left(points) + points.half).toBeCloseTo(left(squares) + squares.half)
        expect(below(points)).toBeCloseTo(
            below(squares) - (squares.half - points.half) * points.tilt
        )
        // Each letter stands under its line of stones.
        const a = points.labels.find((label) => label.text === 'A')
        expect(a?.at.x).toBeCloseTo(points.center({ col: 0, row: 0 }).x)
    })

    it('keeps the same room above the far row for a tall stack', () => {
        expect(points.frame.y - points.center({ col: 0, row: 5 }).y).toBeCloseTo(
            squares.frame.y - squares.center({ col: 0, row: 5 }).y
        )
    })
})

describe('the board seen in perspective', () => {
    const view = viewFor(6, false, 0, false, true)
    const edge = (y: number) => {
        const left = view.project({ x: -view.half, y })
        const right = view.project({ x: view.half, y })
        return right.x - left.x
    }

    it('shows its far edge narrower than its near one, as Game of Y does', () => {
        expect(view.perspective).toBe(true)
        expect(edge(view.half) / edge(-view.half)).toBeCloseTo(0.935, 2)
    })

    it('sets the labels along the near edge larger than at the middle', () => {
        const letters = view.labels.filter((label) => /[A-Z]/.test(label.text))
        for (const label of letters) expect(label.scale).toBeGreaterThan(1)
    })

    it('frames the whole board and its labels', () => {
        const { x, y, width, height } = view.frame
        for (const point of view.outline()) {
            expect(point.x).toBeGreaterThanOrEqual(x)
            expect(point.x).toBeLessThanOrEqual(x + width)
            expect(point.y).toBeGreaterThanOrEqual(y)
            expect(point.y).toBeLessThanOrEqual(y + height)
        }
    })

    it('stays a straight projection seen straight down', () => {
        expect(viewFor(6, true, 0, false, true).perspective).toBe(false)
    })
})
