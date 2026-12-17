import { describe, expect, it } from 'vitest'
import { MARGIN, OUT_OF_TOWN, TILE, outOfTownLayout, outOfTownSide } from './geometry.js'

function tileBox(column: number, row: number) {
    return {
        x: column * TILE - MARGIN,
        y: row * TILE - MARGIN,
        width: TILE + 2 * MARGIN,
        height: TILE + 2 * MARGIN
    }
}

function town(columns: number, rows: number, extra: [number, number][] = []) {
    const cells: [number, number][] = [...extra]
    for (let column = 0; column < columns; column++) {
        for (let row = 0; row < rows; row++) cells.push([column, row])
    }
    const right = Math.max(...cells.map(([column]) => column + 1)) * TILE
    const bottom = Math.max(...cells.map(([, row]) => row + 1)) * TILE
    return {
        frame: { x: -MARGIN, y: -MARGIN, width: right + 2 * MARGIN, height: bottom + 2 * MARGIN },
        taken: cells.map(([column, row]) => tileBox(column, row))
    }
}

const both = { rural: true, guides: true }

describe('the pieces beside the map', () => {
    it('take no room when neither module is played', () => {
        const { frame, taken } = town(3, 3)
        expect(outOfTownLayout(frame, taken, { rural: false, guides: false }, 'right')).toEqual({
            table: frame
        })
    })

    it('lie right of a square town, level with its middle, and widen the drawing', () => {
        const { frame, taken } = town(3, 3)
        const layout = outOfTownLayout(frame, taken, both, 'right')
        const along = OUT_OF_TOWN.rural + OUT_OF_TOWN.between + OUT_OF_TOWN.guides
        expect(layout.rural).toEqual({
            x: frame.x + frame.width + OUT_OF_TOWN.lead,
            y: frame.y + (frame.height - along) / 2
        })
        expect(layout.guides?.y).toBe(layout.rural!.y + OUT_OF_TOWN.rural + OUT_OF_TOWN.between)
        expect(layout.table.width).toBe(
            frame.width + OUT_OF_TOWN.lead + OUT_OF_TOWN.rural + OUT_OF_TOWN.pad
        )
        expect(layout.table.height).toBe(frame.height)
    })

    it('lie below it side by side and deepen the drawing', () => {
        const { frame, taken } = town(3, 3)
        const layout = outOfTownLayout(frame, taken, both, 'below')
        expect(layout.rural?.y).toBe(frame.y + frame.height + OUT_OF_TOWN.lead)
        expect(layout.guides?.x).toBe(layout.rural!.x + OUT_OF_TOWN.rural + OUT_OF_TOWN.between)
        expect(layout.table.width).toBe(frame.width)
        expect(layout.table.height).toBeGreaterThan(frame.height)
    })

    it('settle in a corner the town leaves open', () => {
        const { frame, taken } = town(4, 4, [[4, 3]])
        const layout = outOfTownLayout(frame, taken, both, 'right')
        expect(layout.rural?.x).toBe(4 * TILE + MARGIN + OUT_OF_TOWN.lead)
        expect(layout.guides!.y + OUT_OF_TOWN.guides).toBeLessThanOrEqual(3 * TILE - MARGIN)
        expect(layout.table).toEqual(frame)
    })

    it('move out again when a tile is put in that corner', () => {
        const { frame, taken } = town(4, 4, [
            [4, 3],
            [4, 1]
        ])
        const layout = outOfTownLayout(frame, taken, both, 'right')
        expect(layout.rural?.x).toBe(frame.x + frame.width + OUT_OF_TOWN.lead)
    })

    it('take the side that leaves the drawing largest in its room', () => {
        const { frame, taken } = town(4, 4)
        expect(outOfTownSide(frame, taken, both, { width: 1000, height: 500 })).toBe('right')
        expect(outOfTownSide(frame, taken, both, { width: 390, height: 900 })).toBe('below')
        expect(outOfTownSide(frame, taken, both, { width: 0, height: 0 })).toBe('below')
    })

    it('prefer the open corner where both sides fit the room as well', () => {
        const { frame, taken } = town(4, 4, [[4, 3]])
        expect(outOfTownSide(frame, taken, both, { width: 390, height: 2000 })).toBe('right')
    })
})
