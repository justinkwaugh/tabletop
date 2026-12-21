import { expect } from 'vitest'
import { assertExists, calculateHexGeometry, type BoundingBox } from '@tabletop/common'
import type { RailwayMap, StockMarketChart } from '@tabletop/18xx'
import {
    MarketScenePadding,
    marketGeometry,
    type MarketCellDimensions,
    type MarketGeometry,
    type MarketSide
} from '../src/lib/stock/marketTokenLayout.js'
import type { MarketSection, MarketZone } from '../src/lib/session/titlePresentation.js'

export const HexClearance = 12

export type BoardAreasUnderTest = {
    readonly market?: BoundingBox
    readonly depot?: BoundingBox
    readonly panel?: BoundingBox
}

export type MarketPresentationUnderTest = {
    readonly marketCell?: MarketCellDimensions
    readonly marketZones?: readonly MarketZone[]
    readonly marketWraps?: readonly number[]
    readonly marketSections?: readonly MarketSection[]
    readonly marketMarkers?: unknown
    readonly waitingCompanies?: { readonly sides: readonly MarketSide[] }
}

export type MarketBoardUnderTest = {
    readonly map: RailwayMap
    readonly areas: BoardAreasUnderTest | undefined
    readonly chart: StockMarketChart
    readonly presentation: MarketPresentationUnderTest
    readonly stripBelowHeight?: number
    readonly inPlay?: (locationId: string) => boolean
}

export type DrawnMarket = {
    readonly geometry: MarketGeometry
    readonly scale: number
    readonly sceneWidth: number
    readonly sceneHeight: number
    readonly left: number
    readonly cells: readonly { readonly spaceId: string; readonly box: BoundingBox }[]
    readonly strip?: BoundingBox
}

function boxesApart(first: BoundingBox, second: BoundingBox): boolean {
    return (
        first.x + first.width < second.x ||
        first.x > second.x + second.width ||
        first.y + first.height < second.y ||
        first.y > second.y + second.height
    )
}

function clearOfHexes(
    map: RailwayMap,
    inPlay: (locationId: string) => boolean = () => true
): (box: BoundingBox) => boolean {
    const hexes = map.definition.locations
        .filter((location) => inPlay(location.id))
        .map(({ coordinates }) => {
            const { vertices } = calculateHexGeometry(
                { orientation: map.definition.orientation },
                coordinates
            )
            const xs = vertices.map((vertex) => vertex.x)
            const ys = vertices.map((vertex) => vertex.y)
            const x = Math.min(...xs) - HexClearance
            const y = Math.min(...ys) - HexClearance
            return {
                x,
                y,
                width: Math.max(...xs) + HexClearance - x,
                height: Math.max(...ys) + HexClearance - y
            }
        })
    return (box) => hexes.every((hex) => boxesApart(box, hex))
}

export function drawnMarket(
    area: BoundingBox,
    chart: StockMarketChart,
    presentation: MarketPresentationUnderTest,
    stripBelowHeight = 0
): DrawnMarket {
    const geometry = marketGeometry(chart, presentation.marketCell, presentation.marketZones, {
        wraps: presentation.marketWraps,
        sections: presentation.marketSections,
        waitingSides: presentation.waitingCompanies?.sides,
        tabs: presentation.marketMarkers !== undefined
    })
    const sceneWidth = 2 * MarketScenePadding + geometry.width
    const marketHeight = 2 * MarketScenePadding + geometry.sceneHeight
    const sceneHeight = marketHeight + stripBelowHeight
    const scale = Math.min(area.width / sceneWidth, area.height / sceneHeight)
    const left = area.x + (area.width - sceneWidth * scale) / 2
    const cells = chart.spaces.map((space) => ({
        spaceId: space.id,
        box: {
            x: left + (MarketScenePadding + geometry.columnLefts[space.column]) * scale,
            y:
                area.y +
                (MarketScenePadding +
                    geometry.lineTops[geometry.columnLines[space.column]] +
                    geometry.rowTops[space.row]) *
                    scale,
            width: geometry.cell.width * scale,
            height: geometry.cell.height * scale
        }
    }))
    const strip = stripBelowHeight
        ? {
              x: left,
              y: area.y + marketHeight * scale,
              width: sceneWidth * scale,
              height: stripBelowHeight * scale
          }
        : undefined
    return { geometry, scale, sceneWidth, sceneHeight, left, cells, strip }
}

export function expectBoardAreasClear(board: MarketBoardUnderTest): DrawnMarket {
    const { market, depot, panel } = board.areas ?? {}
    assertExists(market, 'The board has a market area')
    assertExists(depot, 'The board has a depot area')
    const clear = clearOfHexes(board.map, board.inPlay)
    const drawn = drawnMarket(market, board.chart, board.presentation, board.stripBelowHeight)
    const others = panel ? [depot, panel] : [depot]
    const drawnBoxes = [
        ...drawn.cells.map(({ spaceId, box }) => ({ label: spaceId, box })),
        ...(drawn.strip ? [{ label: 'strip below the market', box: drawn.strip }] : [])
    ]
    for (const { label, box } of drawnBoxes) {
        expect(clear(box), label).toBe(true)
        for (const other of others) expect(boxesApart(box, other), label).toBe(true)
    }
    expect(clear(depot), 'depot').toBe(true)
    if (panel) {
        expect(clear(panel), 'panel').toBe(true)
        expect(boxesApart(depot, panel), 'depot and panel').toBe(true)
    }
    return drawn
}
