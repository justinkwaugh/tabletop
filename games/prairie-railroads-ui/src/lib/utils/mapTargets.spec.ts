import { describe, expect, it } from 'vitest'
import { PRAIRIE_MAP } from '@tabletop/prairie-railroads'
import {
    CUBE_RADIUS,
    TARGET_REACH,
    WESTERN_TARGET_HEIGHT,
    WESTERN_TARGET_WIDTH,
    boardLayout
} from './boardLayout.js'

type Point = { x: number; y: number }
type Stretch = readonly [Point, Point]
type Box = { x: number; y: number; width: number; height: number }

const layout = boardLayout(PRAIRIE_MAP)

function cross(o: Point, a: Point, b: Point): number {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
}

function pointToStretch(p: Point, [a, b]: Stretch): number {
    const dx = b.x - a.x
    const dy = b.y - a.y
    const lengthSquared = dx * dx + dy * dy
    const t =
        lengthSquared === 0
            ? 0
            : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSquared))
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}

function crosses([a, b]: Stretch, [c, d]: Stretch): boolean {
    return (
        Math.sign(cross(a, b, c)) * Math.sign(cross(a, b, d)) < 0 &&
        Math.sign(cross(c, d, a)) * Math.sign(cross(c, d, b)) < 0
    )
}

function stretchDistance(first: Stretch, second: Stretch): number {
    if (crosses(first, second)) {
        return 0
    }
    return Math.min(
        pointToStretch(first[0], second),
        pointToStretch(first[1], second),
        pointToStretch(second[0], first),
        pointToStretch(second[1], first)
    )
}

function inside(p: Point, box: Box): boolean {
    return p.x >= box.x && p.x <= box.x + box.width && p.y >= box.y && p.y <= box.y + box.height
}

function boxEdges(box: Box): Stretch[] {
    const corners = [
        { x: box.x, y: box.y },
        { x: box.x + box.width, y: box.y },
        { x: box.x + box.width, y: box.y + box.height },
        { x: box.x, y: box.y + box.height }
    ]
    return corners.map((corner, index): Stretch => [corner, corners[(index + 1) % 4]])
}

function boxToStretch(box: Box, stretch: Stretch): number {
    if (inside(stretch[0], box) || inside(stretch[1], box)) {
        return 0
    }
    return Math.min(...boxEdges(box).map((edge) => stretchDistance(edge, stretch)))
}

function boxesOverlap(a: Box, b: Box): boolean {
    return (
        a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height
    )
}

// Everything within TARGET_REACH of these stretches takes the segment's press: the stretch of
// line its target runs along, and its cube circle's centre.
function segmentTarget(linkId: string): Stretch[] {
    const placed = layout.links[linkId]
    return [
        [placed.reach.from, placed.reach.to],
        [placed.cube, placed.cube]
    ]
}

function targetDistance(first: Stretch[], second: Stretch[]): number {
    return Math.min(...first.flatMap((a) => second.map((b) => stretchDistance(a, b))))
}

function pairs<T>(items: readonly T[]): [T, T][] {
    return items.flatMap((item, index) =>
        items.slice(index + 1).map((other): [T, T] => [item, other])
    )
}

const linkIds = PRAIRIE_MAP.links.map((trackLink) => trackLink.id)

describe('the map’s targets on the fixture map', () => {
    it('take a press about 24 map units around a segment, wider than its cube circle', () => {
        expect(TARGET_REACH).toBeGreaterThanOrEqual(24)
        expect(TARGET_REACH).toBeGreaterThan(CUBE_RADIUS + 6)
        for (const linkId of linkIds) {
            const placed = layout.links[linkId]
            const line: Stretch = [placed.from, placed.to]
            // The stretch lies on the segment.
            expect(pointToStretch(placed.reach.from, line)).toBeLessThan(1e-9)
            expect(pointToStretch(placed.reach.to, line)).toBeLessThan(1e-9)
        }
    })

    it('keep every two segments’ targets apart, as when all are lit at once', () => {
        expect(linkIds.length).toBeGreaterThan(1)
        const touching = pairs(linkIds).filter(
            ([a, b]) => targetDistance(segmentTarget(a), segmentTarget(b)) < 2 * TARGET_REACH
        )
        expect(touching).toEqual([])
    })

    it('take a press over a 56 by 48 box around each Western Build box, clear of the others and of every segment', () => {
        expect(layout.westernBoxes.length).toBeGreaterThan(1)
        for (const box of layout.westernBoxes) {
            const target = box.target
            expect(target.width).toBeGreaterThanOrEqual(WESTERN_TARGET_WIDTH)
            expect(target.height).toBeGreaterThanOrEqual(WESTERN_TARGET_HEIGHT)
            expect(WESTERN_TARGET_WIDTH).toBeGreaterThanOrEqual(56)
            expect(WESTERN_TARGET_HEIGHT).toBeGreaterThanOrEqual(48)
            expect(inside({ x: box.x, y: box.y }, target)).toBe(true)
            expect(inside({ x: box.x + box.width, y: box.y + box.height }, target)).toBe(true)
            for (const linkId of linkIds) {
                const nearest = Math.min(
                    ...segmentTarget(linkId).map((stretch) => boxToStretch(target, stretch))
                )
                expect(nearest).toBeGreaterThanOrEqual(TARGET_REACH)
            }
        }
        const overlapping = pairs(layout.westernBoxes).filter(([a, b]) =>
            boxesOverlap(a.target, b.target)
        )
        expect(overlapping).toEqual([])
    })

    it('take a press about 24 map units around each growth city, clear of every other city', () => {
        const touching = pairs(PRAIRIE_MAP.cities).filter(
            ([a, b]) =>
                Math.hypot(
                    layout.cities[a.id].x - layout.cities[b.id].x,
                    layout.cities[a.id].y - layout.cities[b.id].y
                ) <
                2 * TARGET_REACH
        )
        expect(touching).toEqual([])
    })
})
