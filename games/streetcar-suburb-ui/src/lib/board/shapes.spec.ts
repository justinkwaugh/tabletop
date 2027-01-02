import { describe, expect, it } from 'vitest'
import { TOWN } from '@tabletop/streetcar-suburb'
import { closedPath, dashedOutline, runs, streetsPath } from './shapes.js'
import { boardView } from './view.js'

const cell = (name: string) => TOWN.cellNamed(name)
const sides = (name: string) => TOWN.edgesOf(cell(name))

// Every edge of the runs, as the set of corner pairs they step between.
function stepped(found: number[][]): Set<string> {
    return new Set(
        found.flatMap((run) =>
            run.slice(1).map((corner, k) => [run[k], corner].sort((a, b) => a - b).join('-'))
        )
    )
}

function cornersOf(edges: readonly number[]): Set<string> {
    return new Set(edges.map((edge) => [...TOWN.edgeCorners(edge)].sort((a, b) => a - b).join('-')))
}

describe('runs', () => {
    it('draws a line of joined edges as one run, end to end', () => {
        const line = sides('D4').slice(0, 3)
        const found = runs(line)
        expect(found).toHaveLength(1)
        expect(found[0]).toHaveLength(4)
        expect(stepped(found)).toEqual(cornersOf(line))
    })

    it('goes round a loop in one run that closes on its start', () => {
        const loop = sides('D4')
        const found = runs(loop)
        expect(found).toHaveLength(1)
        expect(found[0][0]).toBe(found[0][6])
        expect(stepped(found)).toEqual(cornersOf(loop))
    })

    it('covers a branching line with a run for each branch, each edge once', () => {
        // Three edges meeting at one corner of D4.
        const corner = TOWN.cornersOf(cell('D4'))[0]
        const branch = TOWN.corners[corner].edges
        const found = runs(branch)
        expect(found.length).toBe(2)
        expect(found.reduce((sum, run) => sum + run.length - 1, 0)).toBe(3)
        expect(stepped(found)).toEqual(cornersOf(branch))
    })

    it('keeps separate lines apart', () => {
        const apart = [sides('A1')[0], sides('H8')[0]]
        expect(runs(apart)).toHaveLength(2)
    })
})

type XY = { x: number; y: number }

// The outlines of a path of straight lines and of rounded corners, a corner by its own point.
function outlinesOf(path: string): XY[][] {
    return path.split('Z').flatMap((outline) => {
        const numbers = outline.match(/-?[\d.]+/g)?.map(Number) ?? []
        const points = numbers.flatMap((x, k) => (k % 2 === 0 ? [{ x, y: numbers[k + 1] }] : []))
        return points.length === 0 ? [] : [points]
    })
}

function contains(outline: readonly XY[], at: XY): boolean {
    let inside = false
    outline.forEach((a, k) => {
        const b = outline[(k + 1) % outline.length]
        if (a.y > at.y === b.y > at.y) return
        if (at.x < ((b.x - a.x) * (at.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
    })
    return inside
}

describe('the streets', () => {
    const view = boardView(false)
    const HALF = 0.06
    const ROUNDED = 0.07
    const planOf = (at: XY) => view.plan(at.x, at.y)
    const inStreets = (at: XY) =>
        outlinesOf(streetsPath(view, HALF, ROUNDED)).filter((outline) =>
            contains(outline, planOf(at))
        ).length %
            2 ===
        1
    const middleOf = (edge: number) => {
        const [a, b] = TOWN.edgeCorners(edge).map((corner) => TOWN.corners[corner].at)
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
    }

    it('cover every street and corner, and no lot', () => {
        for (const edge of TOWN.sides.keys()) expect(inStreets(middleOf(edge))).toBe(true)
        for (const corner of TOWN.corners) expect(inStreets(corner.at)).toBe(true)
        for (const lot of TOWN.cells) expect(inStreets(lot.at)).toBe(false)
    })

    // Whether the closed streets take in the place, itself on a street.
    const isClosed = (
        closed: readonly number[],
        at: XY,
        isOpen: (edge: number) => boolean = () => true
    ) =>
        outlinesOf(closedPath(view, closed, isOpen, HALF, ROUNDED)).some((outline) =>
            contains(outline, planOf(at))
        )
    // So far from the corner along the street, and to its left.
    const beside = (corner: number, edge: number, ahead: number, aside: number) => {
        const from = TOWN.corners[corner].at
        const to = middleOf(edge)
        const length = Math.hypot(to.x - from.x, to.y - from.y)
        const along = { x: (to.x - from.x) / length, y: (to.y - from.y) / length }
        return {
            x: from.x + along.x * ahead - along.y * aside,
            y: from.y + along.y * ahead + along.x * aside
        }
    }
    const corner = TOWN.cornersOf(cell('D4'))[0]
    const [first, second, third] = TOWN.corners[corner].edges

    it('closed, stop at the kerb of two that go on through the corner', () => {
        // Where the kerbs meet, less what rounding the bend takes off.
        const kerb = (2 * HALF) / Math.sqrt(3) - ROUNDED * (2 / Math.sqrt(3) - 1)
        expect(isClosed([first], beside(corner, first, kerb - 0.005, 0))).toBe(false)
        expect(isClosed([first], beside(corner, first, kerb + 0.005, 0))).toBe(true)
        for (const open of [second, third]) {
            expect(isClosed([first], beside(corner, open, 0.05, HALF - 0.005))).toBe(false)
            expect(isClosed([first], beside(corner, open, 0.05, 0.005 - HALF))).toBe(false)
        }
    })

    it('closed, bend past an open one at a kerb as round', () => {
        const closed = [first, second]
        const kerb = (2 * HALF) / Math.sqrt(3) - ROUNDED * (2 / Math.sqrt(3) - 1)
        expect(isClosed(closed, TOWN.corners[corner].at)).toBe(true)
        expect(isClosed(closed, beside(corner, third, kerb - 0.005, 0))).toBe(true)
        expect(isClosed(closed, beside(corner, third, kerb + 0.005, 0))).toBe(false)
        // Beside the closed ones' own kerbs too, on the open one's side.
        for (const edge of closed) {
            const beyond = [HALF + 0.005, -HALF - 0.005].map((aside) =>
                isClosed(closed, beside(corner, edge, 0.03, aside))
            )
            expect(beyond.toSorted()).toEqual([false, true])
        }
    })

    it('close the whole corner under a line that goes on alone', () => {
        const closed = [first, second]
        for (const aside of [0.005 - HALF, 0.001, HALF - 0.005]) {
            expect(isClosed(closed, beside(corner, third, 0.08, aside), () => false)).toBe(true)
        }
    })

    it('close a corner of the rim to its outside', () => {
        const rim = TOWN.corners.findIndex(({ edges }) => edges.length === 2)
        const [one, other] = TOWN.corners[rim].edges
        const { at } = TOWN.corners[rim]
        const inside = {
            x: middleOf(one).x + middleOf(other).x,
            y: middleOf(one).y + middleOf(other).y
        }
        const outwards = { x: 2 * at.x - inside.x, y: 2 * at.y - inside.y }
        const length = Math.hypot(outwards.x, outwards.y)
        const out = {
            x: at.x + (outwards.x / length) * (HALF - 0.005),
            y: at.y + (outwards.y / length) * (HALF - 0.005)
        }
        expect(inStreets(out)).toBe(true)
        expect(isClosed([one], out, () => false)).toBe(true)
        // An open street and a closed one part evenly.
        for (const edge of [one, other]) {
            for (const aside of [-HALF + 0.01, 0, HALF - 0.01]) {
                const place = beside(rim, edge, 0.05, aside)
                expect(isClosed([one], place, (e) => e === other)).toBe(edge === one)
            }
        }
    })
})

describe('dashedOutline', () => {
    it('bends a dash round every corner of a lot, in each view', () => {
        for (const topDown of [false, true]) {
            const corners = boardView(topDown).hexagon(TOWN.cellNamed('D4'), 0.16)
            const dashes = dashedOutline(corners, 3.6, 3)
                .split('M')
                .slice(1)
                .map((dash) => dash.split('L').map((point) => point.trim().split(' ').map(Number)))
            const bent = dashes.filter((points) => points.length === 3).map(([, corner]) => corner)
            expect(bent).toHaveLength(6)
            corners.forEach((corner, k) => {
                expect(bent[k][0]).toBeCloseTo(corner.x, 1)
                expect(bent[k][1]).toBeCloseTo(corner.y, 1)
            })
            expect(dashes).toHaveLength(12)
        }
    })
})
