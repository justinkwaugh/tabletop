import { describe, expect, it } from 'vitest'
import { assertExists, calculateHexGeometry } from '@tabletop/common'
import {
    MapRomania,
    MarketRomania,
    TileSetRomania,
    VariantIdsRomania
} from '@tabletop/1880-romania'
import { RailwayMapState } from '@tabletop/18xx'
import { expectBoardAreasClear } from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapViewRomania } from './mapView.js'
import { PresentationRomania } from './presentation.js'

describe('1880 Romania board', () => {
    it.each([undefined, ...VariantIdsRomania])(
        'draws the market above the map at TOP’s scale, clear of every hex, the depot and the operating order below it (%s)',
        (variant) => {
            const areas = variant
                ? MapViewRomania.variantBoardAreas?.[variant]
                : MapViewRomania.boardAreas
            const board = new RailwayMapState(
                MapRomania,
                TileSetRomania,
                TileSetRomania.createInventory([], variant)
            )
            const inPlay = (locationId: string) => board.inPlay(locationId)
            const drawn = expectBoardAreasClear({
                map: MapViewRomania.map,
                areas,
                chart: MarketRomania,
                presentation: PresentationRomania,
                inPlay
            })
            expect(drawn.scale).toBeCloseTo(1)
            const market = areas?.market
            const depot = areas?.depot
            const panel = areas?.panel
            assertExists(market, 'The board has a market area')
            assertExists(depot, 'The board has a depot area')
            assertExists(panel, 'The board has the operating order panel')
            expect(panel.y).toBeGreaterThan(depot.y + depot.height)
            const topHex = Math.min(
                ...MapViewRomania.map.definition.locations
                    .filter((location) => inPlay(location.id))
                    .map(
                        (location) =>
                            calculateHexGeometry(
                                { orientation: MapViewRomania.map.definition.orientation },
                                location.coordinates
                            ).center.y
                    )
            )
            expect(market.y).toBeLessThan(topHex - 50)
        }
    )
})
