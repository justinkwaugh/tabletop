import { expect, it } from 'vitest'
import { assertExists, calculateHexGeometry, HexOrientation } from '@tabletop/common'
import { EighteenThirtyTwoMarket } from '@tabletop/1832'
import { MarketScenePadding, MarketZoneBannerHeight, marketGeometry } from '@tabletop/18xx-ui'
import { EighteenThirtyTwoMapView } from './mapView.js'
import { EighteenThirtyTwoPresentation } from './presentation.js'

it('keeps every drawn market cell and the depot clear of every hex', () => {
    const area = EighteenThirtyTwoMapView.boardAreas?.market
    const depot = EighteenThirtyTwoMapView.boardAreas?.depot
    assertExists(area, 'The board has a market area')
    assertExists(depot, 'The board has a depot area')
    // A pointy hex of radius 50 reaches 43.3 across and 50 up and down from its centre.
    const hexes = EighteenThirtyTwoMapView.map.definition.locations.map(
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
    const { marketCell, marketZones } = EighteenThirtyTwoPresentation
    const geometry = marketGeometry(EighteenThirtyTwoMarket, marketCell, marketZones)
    const banner = marketZones?.some((zone) => zone.banner) ? MarketZoneBannerHeight : 0
    const width = 2 * MarketScenePadding + geometry.width
    const height = 2 * MarketScenePadding + banner + geometry.height
    const scale = Math.min(area.width / width, area.height / height)
    const left = area.x + (area.width - width * scale) / 2
    const top = area.y + (MarketScenePadding + banner) * scale
    for (const space of EighteenThirtyTwoMarket.spaces) {
        const x = left + (MarketScenePadding + geometry.columnLefts[space.column]) * scale
        const y = top + space.row * geometry.cell.height * scale
        expect(clear(x, y, geometry.cell.width * scale, geometry.cell.height * scale)).toBe(true)
    }
    expect(clear(depot.x, depot.y, depot.width, depot.height)).toBe(true)
})
