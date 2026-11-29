import { describe, expect, it } from 'vitest'
import {
    assertExists,
    calculateHexGeometry,
    HexOrientation,
    type BoundingBox,
    type Point
} from '@tabletop/common'
import { Market1860, ParPrices1860, RefloatPrices1860 } from '@tabletop/1860'
import {
    MarketScenePadding,
    MarketTokenSize,
    marketGeometry,
    marketTokenLayout
} from '@tabletop/18xx-ui'
import { MapView1860 } from './mapView.js'
import { Presentation1860 } from './presentation.js'

describe('1860 board', () => {
    // A flat hex of radius 50 reaches 50 across and 43.3 up and down from its centre; every
    // area keeps 12 map units clear of it.
    const hexes = MapView1860.map.definition.locations.map(
        (location) =>
            calculateHexGeometry(
                { orientation: HexOrientation.Flat, dimensions: { radius: 50 } },
                location.coordinates
            ).center
    )
    const clear = ({ x, y, width, height }: BoundingBox) =>
        hexes.every(
            (hex) =>
                x + width < hex.x - 62 ||
                x > hex.x + 62 ||
                y + height < hex.y - 55.3 ||
                y > hex.y + 55.3
        )
    // A token near a hex's slanted side: 12 map units clear of the hex's own outline, its corners
    // at 50 across and 25 across by 43.3 up and down from its centre.
    const corners = [
        [50, 0],
        [25, 43.3],
        [-25, 43.3],
        [-50, 0],
        [-25, -43.3],
        [25, -43.3]
    ]
    const segmentDistance = (point: Point, from: Point, to: Point) => {
        const dx = to.x - from.x
        const dy = to.y - from.y
        const along = Math.max(
            0,
            Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy))
        )
        return Math.hypot(point.x - from.x - along * dx, point.y - from.y - along * dy)
    }
    const outlineClear = ({ x, y, width, height }: BoundingBox) =>
        hexes.every((hex) => {
            const outline = corners.map(([dx, dy]) => ({ x: hex.x + dx, y: hex.y + dy }))
            const box = [
                { x, y },
                { x: x + width, y },
                { x: x + width, y: y + height },
                { x, y: y + height }
            ]
            const edges = (points: Point[]) =>
                points.map((point, index) => [point, points[(index + 1) % points.length]] as const)
            const inside = box.some(
                (point) =>
                    Math.abs(point.y - hex.y) < 43.3 &&
                    Math.abs(point.x - hex.x) < 50 - Math.abs(point.y - hex.y) * (25 / 43.3)
            )
            const gap = Math.min(
                ...box.flatMap((point) =>
                    edges(outline).map(([a, b]) => segmentDistance(point, a, b))
                ),
                ...outline.flatMap((point) =>
                    edges(box).map(([a, b]) => segmentDistance(point, a, b))
                )
            )
            return !inside && gap >= 12
        })
    const apart = (first: BoundingBox, second: BoundingBox) =>
        first.x + first.width < second.x ||
        first.x > second.x + second.width ||
        first.y + first.height < second.y ||
        first.y > second.y + second.height
    const areas = MapView1860.boardAreas

    const geometry = marketGeometry(
        Market1860,
        Presentation1860.marketCell,
        Presentation1860.marketZones,
        { waitingSides: Presentation1860.waitingCompanies?.sides }
    )
    const sceneWidth = 2 * MarketScenePadding + geometry.width

    it('draws every market cell at TOP’s scale, clear of every hex and the depot', () => {
        const market = areas?.market
        const depot = areas?.depot
        assertExists(market, 'The board has a market area')
        assertExists(depot, 'The board has a depot area')
        const height = 2 * MarketScenePadding + geometry.sceneHeight
        expect(Math.min(market.width / sceneWidth, market.height / height)).toBe(1)
        const left = market.x + (market.width - sceneWidth) / 2
        for (const space of Market1860.spaces) {
            const cell = {
                x: left + MarketScenePadding + geometry.columnLefts[space.column],
                y:
                    market.y +
                    MarketScenePadding +
                    geometry.lineTops[0] +
                    space.row * geometry.cell.height,
                width: geometry.cell.width,
                height: geometry.cell.height
            }
            expect(clear(cell), space.id).toBe(true)
            expect(apart(cell, depot), space.id).toBe(true)
        }
    })

    it('draws a company waiting to float, at any par or restart price, clear of every hex', () => {
        const market = areas?.market
        assertExists(market, 'The board has a market area')
        const left = market.x + (market.width - sceneWidth) / 2
        for (const price of new Set([...ParPrices1860, ...RefloatPrices1860])) {
            const space = Market1860.spaces.find((entry) => entry.price === price)
            assertExists(space, `The market has a ${price} space`)
            const stacks = [{ spaceId: space.id, companyIds: ['first', 'second'] }]
            for (const token of marketTokenLayout(Market1860, { stacks }, geometry, [
                'first',
                'second'
            ])) {
                const box = {
                    x: left + MarketScenePadding + token.x - MarketTokenSize / 2,
                    y: market.y + MarketScenePadding + token.y - MarketTokenSize / 2,
                    width: MarketTokenSize,
                    height: MarketTokenSize
                }
                expect(outlineClear(box), `${price} ${token.companyId}`).toBe(true)
            }
        }
    })

    it('keeps the depot clear of every hex', () => {
        const depot = areas?.depot
        assertExists(depot, 'The board has a depot area')
        expect(clear(depot)).toBe(true)
    })

    it('keeps the company layers clear of every hex and the depot', () => {
        const panel = areas?.panel
        const depot = areas?.depot
        assertExists(panel, 'The board has a panel area')
        assertExists(depot, 'The board has a depot area')
        expect(clear(panel)).toBe(true)
        expect(apart(panel, depot)).toBe(true)
    })
})
