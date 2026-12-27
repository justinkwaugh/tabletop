import { describe, expect, it } from 'vitest'
import { Map1870, Market1870, TileSet1870 } from '@tabletop/1870'
import { createMapDrawing } from '@tabletop/18xx-ui'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1870 } from './mapView.js'
import { Presentation1870 } from './presentation.js'

describe('1870 board', () => {
    const drawing = (markers: readonly { locationId: string; kind: string }[]) =>
        createMapDrawing(
            Map1870,
            { tileSet: TileSet1870, inventory: TileSet1870.createInventory(), markers },
            MapView1870
        )
    const entryFor = (scene: ReturnType<typeof drawing>, locationId: string) => {
        const entry = scene.locations.find((candidate) => candidate.location.id === locationId)
        if (!entry) throw new Error(`No hex ${locationId}`)
        return entry
    }

    it('puts the Southwest’s markers between its spikes, clear of each other', () => {
        const entry = entryFor(
            drawing([
                { locationId: 'N1', kind: 'destination:MKT' },
                { locationId: 'N1', kind: 'destination:ATSF' }
            ]),
            'N1'
        )
        const tokens = entry.revenueAnnotations.flatMap((mark) =>
            mark.kind === 'token' ? [{ id: mark.markerId, x: mark.x, y: mark.y }] : []
        )
        expect(tokens).toEqual(
            expect.arrayContaining([
                expect.objectContaining({ id: 'destination:MKT', x: 27, y: 18 }),
                expect.objectContaining({ id: 'destination:ATSF', x: -2, y: 33 })
            ])
        )
        const home = entry.drawing.printedTokens[0].center
        expect(home.x).toBeCloseTo(27, 0)
        expect(home.y).toBeCloseTo(-18, 0)
    })

    it('keeps a port clear of the river', () => {
        const entry = entryFor(drawing([{ locationId: 'H17', kind: 'port' }]), 'H17')
        const port = entry.revenueAnnotations.find((mark) => mark.kind === 'symbol')
        if (!port) throw new Error('Memphis shows its port')
        const line = entry.printedLines[0]
        for (const point of line.points ?? [])
            expect(Math.hypot(point.x - port.x, point.y - port.y)).toBeGreaterThan(line.width / 2)
    })

    it('keeps every drawn market cell and the depot clear of every hex and each other', () => {
        expectBoardAreasClear({
            map: MapView1870.map,
            areas: MapView1870.boardAreas,
            chart: Market1870,
            presentation: Presentation1870
        })
    })
})
