import { describe, expect, it } from 'vitest'
import {
    assertExists,
    calculateHexGeometry,
    HexOrientation,
    type BoundingBox
} from '@tabletop/common'
import { Market1848 } from '@tabletop/1848'
import { MarketScenePadding, marketGeometry } from '@tabletop/18xx-ui'
import { MapView1848 } from './mapView.js'
import { Presentation1848 } from './presentation.js'

describe('1848 board', () => {
    // A pointy hex of radius 50 reaches 43.3 across and 50 up and down from its centre; every
    // area keeps 12 map units clear of it.
    const hexes = MapView1848.map.definition.locations.map(
        (location) =>
            calculateHexGeometry(
                { orientation: HexOrientation.Pointy, dimensions: { radius: 50 } },
                location.coordinates
            ).center
    )
    const clear = ({ x, y, width, height }: BoundingBox) =>
        hexes.every(
            (hex) =>
                x + width < hex.x - 55.3 ||
                x > hex.x + 55.3 ||
                y + height < hex.y - 62 ||
                y > hex.y + 62
        )
    const apart = (first: BoundingBox, second: BoundingBox) =>
        first.x + first.width < second.x ||
        first.x > second.x + second.width ||
        first.y + first.height < second.y ||
        first.y > second.y + second.height
    const areas = MapView1848.boardAreas

    it('draws every market cell, the Bank of England’s row too, at TOP’s scale and clear of the rest', () => {
        const market = areas?.market
        const depot = areas?.depot
        const panel = areas?.panel
        assertExists(market, 'The board has a market area')
        assertExists(depot, 'The board has a depot area')
        assertExists(panel, 'The board has the Bank of England’s area')
        const geometry = marketGeometry(
            Market1848,
            Presentation1848.marketCell,
            Presentation1848.marketZones
        )
        const width = 2 * MarketScenePadding + geometry.width
        const height = 2 * MarketScenePadding + geometry.height
        expect(Math.min(market.width / width, market.height / height)).toBe(1)
        const left = market.x + (market.width - width) / 2
        for (const space of Market1848.spaces) {
            const cell = {
                x: left + MarketScenePadding + geometry.columnLefts[space.column],
                y: market.y + MarketScenePadding + space.row * geometry.cell.height,
                width: geometry.cell.width,
                height: geometry.cell.height
            }
            expect(clear(cell), space.id).toBe(true)
            expect(apart(cell, depot), space.id).toBe(true)
            expect(apart(cell, panel), space.id).toBe(true)
        }
    })

    it('keeps the depot and the Bank of England clear of every hex and each other', () => {
        const depot = areas?.depot
        const panel = areas?.panel
        assertExists(depot, 'The board has a depot area')
        assertExists(panel, 'The board has the Bank of England’s area')
        expect(clear(depot)).toBe(true)
        expect(clear(panel)).toBe(true)
        expect(apart(depot, panel)).toBe(true)
    })
})
