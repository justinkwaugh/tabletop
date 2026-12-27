import { describe, expect, it } from 'vitest'
import { assertExists, calculateHexGeometry, type BoundingBox, type Point } from '@tabletop/common'
import { Market1860, ParPrices1860, RefloatPrices1860 } from '@tabletop/1860'
import { MarketScenePadding, MarketTokenSize, marketTokenLayout } from '@tabletop/18xx-ui'
import {
    drawnMarket,
    expectBoardAreasClear,
    HexClearance
} from '../../../../libs/18xx-ui/test/boardAreas.js'
import { MapView1860 } from './mapView.js'
import { Presentation1860 } from './presentation.js'

describe('1860 board', () => {
    const hexes = MapView1860.map.definition.locations.map((location) =>
        calculateHexGeometry(
            { orientation: MapView1860.map.definition.orientation },
            location.coordinates
        )
    )
    const segmentDistance = (point: Point, from: Point, to: Point) => {
        const dx = to.x - from.x
        const dy = to.y - from.y
        const along = Math.max(
            0,
            Math.min(1, ((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy))
        )
        return Math.hypot(point.x - from.x - along * dx, point.y - from.y - along * dy)
    }
    const edges = (points: readonly Point[]) =>
        points.map((point, index) => [point, points[(index + 1) % points.length]] as const)
    const within = (point: Point, outline: readonly Point[]) => {
        const sides = edges(outline).map(
            ([a, b]) => (b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x)
        )
        return sides.every((side) => side > 0) || sides.every((side) => side < 0)
    }
    // Clear of each hex's own outline rather than its bounding box, so a token may sit beside a
    // hex's slanted side.
    const outlineClear = ({ x, y, width, height }: BoundingBox) =>
        hexes.every(({ vertices }) => {
            const box = [
                { x, y },
                { x: x + width, y },
                { x: x + width, y: y + height },
                { x, y: y + height }
            ]
            const gap = Math.min(
                ...box.flatMap((point) =>
                    edges(vertices).map(([a, b]) => segmentDistance(point, a, b))
                ),
                ...vertices.flatMap((point) =>
                    edges(box).map(([a, b]) => segmentDistance(point, a, b))
                )
            )
            return !box.some((point) => within(point, vertices)) && gap >= HexClearance
        })
    const areas = MapView1860.boardAreas

    it('draws every market cell at TOP’s scale, clear of every hex, the depot and the company layers', () => {
        const drawn = expectBoardAreasClear({
            map: MapView1860.map,
            areas,
            chart: Market1860,
            presentation: Presentation1860
        })
        expect(drawn.scale).toBe(1)
    })

    it('draws a company waiting to float, at any par or restart price, clear of every hex', () => {
        const market = areas?.market
        assertExists(market, 'The board has a market area')
        const { geometry, left } = drawnMarket(market, Market1860, Presentation1860)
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
})
