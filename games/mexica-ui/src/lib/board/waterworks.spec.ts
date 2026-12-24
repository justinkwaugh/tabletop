import { describe, expect, it } from 'vitest'
import { type Cell, cellAt, columnOf, isLand, LAND_CELLS, rowOf } from '@tabletop/mexica'
import { LOOK_URLS } from './lookUrls.js'
import { canalSurface, lastWaterworks, spillLooks, waterworks } from './waterworks.js'
import { CELL } from './view.js'

const landAt = (column: number, row: number) => {
    const cell = cellAt(column, row)
    return cell !== undefined && isLand(cell)
}

// A square of land on the north coast with land either side of it, also on the coast.
function northCoastBetweenLand(): Cell {
    const found = LAND_CELLS.find((cell) => {
        const [column, row] = [columnOf(cell), rowOf(cell)]
        return (
            row > 0 &&
            !landAt(column, row - 1) &&
            landAt(column - 1, row) &&
            landAt(column + 1, row) &&
            !landAt(column - 1, row - 1) &&
            !landAt(column + 1, row - 1) &&
            landAt(column, row + 1)
        )
    })
    if (found === undefined) throw new Error('No such square on the board')
    return found
}

// A square of land with land all round it, corners too.
function inland(): Cell {
    const found = LAND_CELLS.find((cell) => {
        const [column, row] = [columnOf(cell), rowOf(cell)]
        return [-1, 0, 1].every((dx) => [-1, 0, 1].every((dy) => landAt(column + dx, row + dy)))
    })
    if (found === undefined) throw new Error('No such square on the board')
    return found
}

describe('waterworks', () => {
    it("spills rocks over the shore cut short either side of a canal's mouth", () => {
        const canal = northCoastBetweenLand()
        const works = waterworks(LAND_CELLS, new Set([canal]))
        expect(works.spills).toHaveLength(2)
        const top = rowOf(canal) * CELL
        for (const spill of works.spills) expect(spill.box.y).toBeLessThan(top)
    })

    it('leaves no shore in the mouth of a canal', () => {
        const canal = northCoastBetweenLand()
        const works = waterworks(LAND_CELLS, new Set([canal]))
        const [left, right] = [columnOf(canal) * CELL, (columnOf(canal) + 1) * CELL]
        const top = rowOf(canal) * CELL
        const inMouth = works.zones.some((zone) =>
            zone.points.split(' ').some((point) => {
                const [x, y] = point.split(',').map(Number)
                return x > left + 0.5 && x < right - 0.5 && y < top - 0.5
            })
        )
        expect(inMouth).toBe(false)
    })

    it('banks a canal on every side it meets land, and builds nothing without canals', () => {
        const canal = northCoastBetweenLand()
        const works = waterworks(LAND_CELLS, new Set([canal]))
        expect(works.banks.filter((bank) => bank.key.startsWith('bank-'))).toHaveLength(3)
        const none = waterworks(LAND_CELLS, new Set())
        expect(none.banks).toHaveLength(0)
        expect(none.spills).toHaveLength(0)
    })

    it('joins the kerbs round each corner of a canal with land on both sides and across, in the square across', () => {
        const canal = inland()
        const works = waterworks(LAND_CELLS, new Set([canal]))
        expect(works.joins).toHaveLength(4)
        const [left, top] = [columnOf(canal) * CELL, rowOf(canal) * CELL]
        for (const join of works.joins) {
            const points = join.stone.split(' ').map((point) => point.split(',').map(Number))
            const outside = points.every(
                ([x, y]) =>
                    x <= left + 1e-9 ||
                    x >= left + CELL - 1e-9 ||
                    y <= top + 1e-9 ||
                    y >= top + CELL - 1e-9
            )
            expect(outside).toBe(true)
        }
        const coast = waterworks(LAND_CELLS, new Set([northCoastBetweenLand()]))
        expect(coast.joins.map((join) => join.key.split('-').at(-1)).toSorted()).toEqual([
            'se',
            'sw'
        ])
    })
})

describe('the last waterworks', () => {
    const square = (column: number, row: number): Cell => {
        const cell = cellAt(column, row)
        if (cell === undefined) throw new Error(`No square at ${column}, ${row}`)
        return cell
    }

    it('gives the same works back for the same canals, and new ones for others', () => {
        const [a, b] = [square(5, 5), square(6, 5)]
        const first = lastWaterworks(LAND_CELLS, new Set([a, b]))
        expect(lastWaterworks(LAND_CELLS, new Set([b, a]))).toBe(first)
        const other = lastWaterworks(LAND_CELLS, new Set([a]))
        expect(other).not.toBe(first)
        expect(other).toEqual(waterworks(LAND_CELLS, new Set([a])))
        // Back to the canals of a moment ago, as an undone dig goes.
        expect(lastWaterworks(LAND_CELLS, new Set([a, b]))).toBe(first)
    })

    it('leaves the squares still filling out of the canal surface', () => {
        const [a, b] = [square(5, 5), square(6, 5)]
        const works = waterworks(LAND_CELLS, new Set([a, b]))
        const all = canalSurface(works, new Set())
        const part = canalSurface(works, new Set([b]))
        expect(part.length).toBeGreaterThan(0)
        expect(part.length).toBeLessThan(all.length)
        expect(canalSurface(works, new Set([a, b]))).toBe('')
    })
})

describe('the spill looks', () => {
    it('are saved for every spill the island can have, and no others', () => {
        const saved = Object.keys(LOOK_URLS).filter((look) => look.startsWith('spill-'))
        expect(saved.toSorted()).toEqual([...spillLooks(LAND_CELLS)].toSorted())
    })
})
