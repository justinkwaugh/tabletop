import { describe, expect, it } from 'vitest'
import { HexKind } from '@tabletop/wabash-cannonball'
import { HEX_RADIUS } from './boardGeometry.js'
import { WABASH_TAG, cubeLayout, developmentDot, labelBands, type Box } from './cubeLayout.js'

function most(kind: HexKind): number {
    return kind === HexKind.StartCity ? 1 : 5
}

const KINDS = [
    HexKind.Farm,
    HexKind.City,
    HexKind.IndustrialCity,
    HexKind.Chicago,
    HexKind.StartCity
] as const

// A flat-top hex of the board's radius, centred on the origin.
function insideHex(box: Box): boolean {
    const halfWidthAt = (dy: number) => HEX_RADIUS - Math.abs(dy) / Math.sqrt(3)
    const inner = (Math.sqrt(3) / 2) * HEX_RADIUS
    const corners = [
        [box.x, box.y],
        [box.x + box.size, box.y],
        [box.x, box.y + box.size],
        [box.x + box.size, box.y + box.size]
    ]
    return corners.every(([x, y]) => Math.abs(y) <= inner && Math.abs(x) <= halfWidthAt(y))
}

function overlaps(a: Box, b: { x: number; y: number; width: number; height: number }) {
    return a.x < b.x + b.width && b.x < a.x + a.size && a.y < b.y + b.height && b.y < a.y + a.size
}

describe('cube layout', () => {
    it('places one square per railroad, up to five, in every hex kind that holds track', () => {
        for (const kind of KINDS) {
            for (let count = 1; count <= most(kind); count++) {
                expect(cubeLayout(kind, count)).toHaveLength(count)
            }
        }
    })

    it('keeps every square inside the hex and apart from the others', () => {
        for (const kind of KINDS) {
            for (let count = 1; count <= most(kind); count++) {
                const boxes = cubeLayout(kind, count)
                expect(boxes.every(insideHex), `${kind} ${count}`).toBe(true)
                boxes.forEach((box, i) =>
                    boxes.slice(i + 1).forEach((other) => {
                        const touching = overlaps(box, {
                            ...other,
                            width: other.size,
                            height: other.size
                        })
                        expect(touching, `${kind} ${count}`).toBe(false)
                    })
                )
            }
        }
    })

    it('keeps the squares clear of the hex’s printed figures, name and development dot', () => {
        for (const kind of KINDS) {
            const dot = developmentDot(kind)
            const dotBox = {
                x: dot.x - dot.radius,
                y: dot.y - dot.radius,
                width: dot.radius * 2,
                height: dot.radius * 2
            }
            for (let count = 1; count <= most(kind); count++) {
                for (const box of cubeLayout(kind, count)) {
                    expect(overlaps(box, dotBox), `${kind} ${count} dot`).toBe(false)
                    for (const band of labelBands(kind)) {
                        expect(overlaps(box, band), `${kind} ${count} ${band.label}`).toBe(false)
                    }
                }
            }
        }
    })

    it('draws five railroads in a city no smaller than 8 units a side', () => {
        for (const kind of [HexKind.City, HexKind.IndustrialCity, HexKind.Chicago]) {
            expect(Math.min(...cubeLayout(kind, 5).map((box) => box.size))).toBeGreaterThanOrEqual(
                8
            )
        }
    })

    it('fits Fort Wayne’s Wabash tag inside its hex, clear of its development dot and figures', () => {
        const tag = { x: WABASH_TAG.x, y: WABASH_TAG.y, size: WABASH_TAG.width }
        expect(insideHex({ ...tag, size: WABASH_TAG.height })).toBe(true)
        expect(
            insideHex({
                x: tag.x + WABASH_TAG.width - WABASH_TAG.height,
                y: tag.y,
                size: WABASH_TAG.height
            })
        ).toBe(true)
        const dot = developmentDot(HexKind.City)
        expect(WABASH_TAG.x).toBeGreaterThan(dot.x + dot.radius)
        const [figures] = labelBands(HexKind.City)
        expect(WABASH_TAG.y + WABASH_TAG.height).toBeLessThanOrEqual(figures.y)
    })
})
