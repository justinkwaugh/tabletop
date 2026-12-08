import { describe, expect, it } from 'vitest'
import { BOARD_HEIGHT, BOARD_WIDTH } from './boardGeometry.js'
import {
    COASTS,
    GROUND_EXTENT,
    HACHURE,
    ISLAND,
    PLACE_NAMES,
    RIVERS,
    TERRAIN,
    WATER
} from '$lib/data/geography.js'
import { declaredTokens } from '$lib/testing/paletteSource.js'
import { COAST_WIDTH, PLACE_NAME_STYLE, TERRAIN_FILL, WATER_LINES } from './ground.js'

const tokens = declaredTokens()

describe('the ground', () => {
    it('fills each of the eight terrains with its own declared token', () => {
        expect(TERRAIN.map(({ terrain }) => terrain)).toEqual([
            'coast-edge',
            'deciduous',
            'mixed',
            'tallgrass',
            'parchment',
            'prairie-edge',
            'pine',
            'conifer'
        ])
        const fills = TERRAIN.map(({ terrain }) => TERRAIN_FILL[terrain])
        expect(new Set(fills).size).toBe(8)
        for (const fill of fills) {
            const name = /^var\(--(wc-terrain-[a-z-]+)\)$/.exec(fill)?.[1] ?? ''
            expect(tokens.get(name), fill).toMatch(/^#[0-9a-f]{6}$/)
        }
    })

    it('lays the first terrain over the whole ground, and the ground well past the board on every side', () => {
        const { x, y, width, height } = GROUND_EXTENT
        expect(TERRAIN[0].d).toBe(`M${x} ${y}h${width}v${height}h-${width}z`)
        // The widest frame at rest shows about 380 map units beside the board, and full screen
        // about 420 above and below it.
        expect(-x).toBeGreaterThanOrEqual(700)
        expect(x + width - BOARD_WIDTH).toBeGreaterThanOrEqual(700)
        expect(-y).toBeGreaterThanOrEqual(400)
        expect(y + height - BOARD_HEIGHT).toBeGreaterThanOrEqual(400)
    })

    it('keeps every path as data: absolute moves and lines, nothing else', () => {
        const paths = [
            ...TERRAIN.slice(1).map(({ d }) => d),
            WATER,
            ISLAND,
            COASTS,
            ...RIVERS.map(({ d }) => d)
        ]
        for (const d of paths) expect(d).toMatch(/^M[-\d. MLZ]+$/)
        expect(HACHURE).toMatch(/^(M-?[\d.]+ -?[\d.]+l-?[\d.]+ -?[\d.]+)+$/)
        expect(RIVERS.length).toBeGreaterThanOrEqual(6)
    })

    it('strokes three water lines off every shore, outermost first, thinner and fainter going out', () => {
        expect(WATER_LINES.map((line) => line.band)).toEqual([3, 2, 1])
        for (const line of WATER_LINES) {
            const gap = 2.2 + 4.4 * line.band
            const width = 1.05 - 0.18 * (line.band - 1)
            expect(line.alpha).toBeCloseTo(1 - 0.22 * (line.band - 1), 6)
            expect(line.outer).toBeCloseTo(2 * (gap + width), 6)
            expect(line.inner).toBeCloseTo(2 * gap, 6)
        }
        expect(COAST_WIDTH).toBe(1.3)
    })

    it('names ten places: water and rivers in italics, land in spaced capitals', () => {
        expect(PLACE_NAMES.map((name) => name.text)).toEqual([
            'Lake Erie',
            'Atlantic',
            'CANADA',
            'NEW ENGLAND',
            'ILLINOIS',
            'INDIANA',
            'KENTUCKY',
            'VIRGINIA',
            'Ohio River',
            'Wabash River'
        ])
        for (const name of PLACE_NAMES) {
            const style = PLACE_NAME_STYLE[name.kind]
            if (name.kind === 'land') {
                expect(name.text).toBe(name.text.toUpperCase())
                expect(name.spacing).toBeGreaterThan(3)
                expect(style).toEqual({ fill: 'var(--wc-land-name)', fontStyle: 'normal' })
            } else {
                expect(style).toEqual({ fill: 'var(--wc-water-name)', fontStyle: 'italic' })
            }
        }
    })
})
