import { describe, expect, it } from 'vitest'
import {
    assertExists,
    calculateHexGeometry,
    HexOrientation,
    type BoundingBox
} from '@tabletop/common'
import { Market1839, TileSet1839 } from '@tabletop/1839'
import { MarketScenePadding, marketGeometry } from '@tabletop/18xx-ui'
import { MapView1839 } from './mapView.js'
import { Presentation1839 } from './presentation.js'

describe('1839 board', () => {
    // A pointy hex of radius 50 reaches 43.3 across and 50 up and down from its center; every
    // area keeps 12 map units clear of it.
    const hexes = MapView1839.map.definition.locations.map(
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

    it('draws both markets’ cells clear of the map and the depot', () => {
        const market = MapView1839.boardAreas?.market
        const depot = MapView1839.boardAreas?.depot
        assertExists(market, 'The board has a market area')
        assertExists(depot, 'The board has a depot area')
        const geometry = marketGeometry(
            Market1839,
            Presentation1839.marketCell,
            Presentation1839.marketZones,
            { sections: Presentation1839.marketSections }
        )
        const width = 2 * MarketScenePadding + geometry.width
        const height = 2 * MarketScenePadding + geometry.sceneHeight
        const scale = Math.min(market.width / width, market.height / height)
        const left = market.x + (market.width - width * scale) / 2
        for (const space of Market1839.spaces) {
            const cell = {
                x: left + (MarketScenePadding + geometry.columnLefts[space.column]) * scale,
                y: market.y + (MarketScenePadding + geometry.rowTops[space.row]) * scale,
                width: geometry.cell.width * scale,
                height: geometry.cell.height * scale
            }
            expect(clear(cell), space.id).toBe(true)
            expect(apart(cell, depot), space.id).toBe(true)
        }
    })

    it('keeps the depot clear of every hex', () => {
        const depot = MapView1839.boardAreas?.depot
        assertExists(depot, 'The board has a depot area')
        expect(clear(depot)).toBe(true)
    })

    it('places the two stops of every tile and hex that prints two cities', () => {
        const pairs = [
            ...TileSet1839.definitions.map(({ id, face }) => ({ id, face })),
            ...MapView1839.map.definition.locations.map((location) => ({
                id: location.id,
                face: location.preprintedTile
            }))
        ].filter(({ face }) => face.nodes.filter(({ kind }) => kind === 'city').length > 1)
        expect(pairs.length).toBeGreaterThan(20)
        for (const { id, face } of pairs)
            for (const node of face.nodes)
                expect(
                    MapView1839.layouts?.[id]?.nodePositions?.[node.id],
                    `${id} ${node.id}`
                ).toBeDefined()
    })
})
