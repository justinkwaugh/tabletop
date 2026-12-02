import { describe, expect, it } from 'vitest'
import { assert, assertExists } from '@tabletop/common'
import {
    MakerTileAppearance,
    createMapDrawing,
    tileDrawingStyle,
    tilePathPoint
} from '@tabletop/18xx-ui'
import { Homes1828, Map1828, PrrId } from '@tabletop/1828'
import { MapView1828 } from './mapView.js'

const scene = createMapDrawing(Map1828, undefined, {
    ...MapView1828,
    drawingStyle: tileDrawingStyle(MakerTileAppearance)
})
const altoona = scene.locations.find(({ location }) => location.id === 'H16')
assertExists(altoona, 'The map has Altoona')
const bypass = altoona.drawing.paths.find((path) => path.id === 'bypass')
assertExists(bypass, 'Altoona has a bypass')
const [city] = altoona.drawing.nodes
const halfTrack = MakerTileAppearance.trackWidth / 2
const bowFoot = tilePathPoint(bypass, 0.5).y + halfTrack

describe('1828 Altoona', () => {
    it("bows the through track below the PRR's station, leaving each side straight", () => {
        expect(Homes1828.H16).toBe(PrrId)
        for (let t = 0; t <= 1; t += 0.025) {
            const point = tilePathPoint(bypass, t)
            expect(Math.hypot(point.x - city.center.x, point.y - city.center.y)).toBeGreaterThan(
                city.slotRadius + halfTrack
            )
        }
        expect(bowFoot).toBeGreaterThan(city.center.y)
        expect(bypass.controls[0].y).toBeCloseTo(bypass.start.y)
        expect(bypass.controls[1].y).toBeCloseTo(bypass.end.y)
    })

    it('prints its value above the station and its name under the bow', () => {
        expect(city.revenueCells).toHaveLength(2)
        for (const cell of city.revenueCells)
            expect(cell.y).toBeLessThan(city.center.y - city.slotRadius)
        const [name] = altoona.nameArcs
        assert(name.below, 'The name curves under the bow')
        expect(name.radius).toBeGreaterThan(bowFoot)
    })
})
