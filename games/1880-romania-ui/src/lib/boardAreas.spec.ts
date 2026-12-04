import { describe, expect, it } from 'vitest'
import { assertExists, calculateHexGeometry, HexOrientation } from '@tabletop/common'
import {
    MapRomania,
    MarketRomania,
    TileSetRomania,
    VariantIdsRomania
} from '@tabletop/1880-romania'
import { RailwayMapState } from '@tabletop/18xx'
import { MarketScenePadding, marketGeometry } from '@tabletop/18xx-ui'
import { MapViewRomania } from './mapView.js'
import { PresentationRomania } from './presentation.js'

describe('1880 Romania board', () => {
    it.each([undefined, ...VariantIdsRomania])(
        'keeps every drawn market cell and the depot clear of every hex and each other (%s)',
        (variant) => {
            const areas = variant
                ? MapViewRomania.variantBoardAreas?.[variant]
                : MapViewRomania.boardAreas
            const board = new RailwayMapState(
                MapRomania,
                TileSetRomania,
                TileSetRomania.createInventory([], variant)
            )
            // A pointy hex of radius 50 reaches 43.3 across and 50 up and down from its center; the
            // hexes a variant's board leaves out are not drawn.
            const hexes = MapViewRomania.map.definition.locations
                .filter((location) => board.inPlay(location.id))
                .map(
                    (location) =>
                        calculateHexGeometry(
                            { orientation: HexOrientation.Pointy, dimensions: { radius: 50 } },
                            location.coordinates
                        ).center
                )
            const clear = (x: number, y: number, width: number, height: number) =>
                hexes.every(
                    (hex) =>
                        x + width < hex.x - 55.3 ||
                        x > hex.x + 55.3 ||
                        y + height < hex.y - 62 ||
                        y > hex.y + 62
                )
            const geometry = marketGeometry(
                MarketRomania,
                PresentationRomania.marketCell,
                PresentationRomania.marketZones
            )
            const width = 2 * MarketScenePadding + geometry.width
            const height = 2 * MarketScenePadding + geometry.height
            const area = areas?.market
            const depot = areas?.depot
            assertExists(area, 'The board has a market area')
            assertExists(depot, 'The board has a depot area')
            const scale = Math.min(area.width / width, area.height / height)
            const left = area.x + (area.width - width * scale) / 2
            for (const space of MarketRomania.spaces) {
                const x = left + (MarketScenePadding + geometry.columnLefts[space.column]) * scale
                const y = area.y + (MarketScenePadding + space.row * geometry.cell.height) * scale
                const cellWidth = geometry.cell.width * scale
                const cellHeight = geometry.cell.height * scale
                expect(clear(x, y, cellWidth, cellHeight)).toBe(true)
                expect(
                    x + cellWidth < depot.x ||
                        x > depot.x + depot.width ||
                        y + cellHeight < depot.y ||
                        y > depot.y + depot.height
                ).toBe(true)
            }
            expect(clear(depot.x, depot.y, depot.width, depot.height)).toBe(true)
            // The operating order list below the depot, clear of the map and the depot.
            const panel = areas?.panel
            assertExists(panel, 'The board has the operating order panel')
            expect(clear(panel.x, panel.y, panel.width, panel.height)).toBe(true)
            expect(panel.y).toBeGreaterThan(depot.y + depot.height)
            // TOP's market scale: the cells at their natural size.
            expect(scale).toBeCloseTo(1)
            // The market stands above the map.
            expect(area.y).toBeLessThan(Math.min(...hexes.map((hex) => hex.y)) - 50)
        }
    )
})
