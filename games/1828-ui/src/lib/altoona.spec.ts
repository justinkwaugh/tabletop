import { describe, expect, it } from 'vitest'
import { assertExists, HexOrientation } from '@tabletop/common'
import { createTileDrawing, tilePathPoint } from '@tabletop/18xx-ui'
import { Homes1828, Map1828, PrrId } from '@tabletop/1828'
import { MapView1828 } from './mapView.js'

const StationRadius = 14.4
const HalfTrackWidth = 3.5

describe('1828 Altoona', () => {
    it("draws the through track around the PRR's station, below it", () => {
        expect(Homes1828.H16).toBe(PrrId)
        const drawing = createTileDrawing(
            Map1828.location('H16').preprintedTile,
            HexOrientation.Pointy,
            0,
            MapView1828.layouts?.H16,
            { citySlotRadius: StationRadius }
        )
        const bypass = drawing.paths.find((path) => path.id === 'bypass')
        const [city] = drawing.nodes
        assertExists(bypass, 'Altoona has a bypass')
        const points = Array.from({ length: 41 }, (_, index) => tilePathPoint(bypass, index / 40))
        for (const point of points)
            expect(Math.hypot(point.x - city.center.x, point.y - city.center.y)).toBeGreaterThan(
                StationRadius + HalfTrackWidth
            )
        expect(points[20].y).toBeGreaterThan(city.center.y)
        // It leaves each side straight, as the board prints it.
        expect(bypass.controls[0].y).toBeCloseTo(bypass.start.y)
        expect(bypass.controls[1].y).toBeCloseTo(bypass.end.y)
    })
})
