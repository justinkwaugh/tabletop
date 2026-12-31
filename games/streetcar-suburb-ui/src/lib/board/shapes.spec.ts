import { describe, expect, it } from 'vitest'
import { TOWN } from '@tabletop/streetcar-suburb'
import { dashedOutline, runs, streetShape } from './shapes.js'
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

describe('streetShape', () => {
    const WIDTH = 0.12
    const area = (points: readonly { x: number; y: number }[]) =>
        Math.abs(
            points.reduce((sum, p, k) => {
                const q = points[(k + 1) % points.length]
                return sum + p.x * q.y - q.x * p.y
            }, 0) / 2
        )
    const length = 1 / Math.sqrt(3)

    it('shares the corners between stretches that meet, covering the street once', () => {
        // Six streets round a lot: a ring as wide as a street, the lot's own hexagon in its middle.
        const ring = streetShape(sides('D4'), WIDTH)
        const total = ring.reduce((sum, stretch) => sum + area(stretch), 0)
        // Each stretch ends at its corners in a point, its share of the three streets there.
        const wedge = (WIDTH * WIDTH) / (4 * Math.sqrt(3))
        expect(total).toBeCloseTo(6 * (WIDTH * length - 2 * wedge), 6)
    })

    it('stops short of the streets that go on past its ends', () => {
        const edge = TOWN.edgesOf(cell('D4'))[0]
        const [stretch] = streetShape([edge], WIDTH)
        const [a, b] = TOWN.edgeCorners(edge).map((corner) => TOWN.corners[corner].at)
        for (const end of [a, b]) {
            const nearest = Math.min(...stretch.map((p) => Math.hypot(p.x - end.x, p.y - end.y)))
            expect(nearest).toBeCloseTo(WIDTH / Math.sqrt(3), 6)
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
