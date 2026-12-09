import { expect, it } from 'vitest'
import {
    createRectangularStockMarketSpaces,
    placeStockMarker,
    StockMarketChart,
    type StockMarket
} from '@tabletop/18xx'
import type { Point } from '@tabletop/common'
import type { MarketZone } from '../session/titlePresentation.js'
import {
    marketTokenLayout,
    expandedMarketStack,
    MarketCellHeight,
    MarketCellWidth,
    MarketScenePadding,
    MarketSectionGap,
    MarketSectionHeadingHeight,
    MarketTokenSize,
    MarketWaitingRowHeight,
    MarketZoneGap,
    marketGeometry,
    marketLowerRightSpace
} from './marketTokenLayout.js'

function expectSingleOrderedColumn(expanded: readonly Point[], marketWidth: number) {
    expect(expanded.length).toBeGreaterThan(3)
    for (const [index, point] of expanded.entries()) {
        expect(point.x).toBe(expanded[0].x)
        expect(point.x - MarketTokenSize / 2).toBeGreaterThanOrEqual(0)
        expect(point.x + MarketTokenSize / 2).toBeLessThanOrEqual(marketWidth)
        expect(point.y - MarketTokenSize / 2).toBeGreaterThanOrEqual(0)
        if (index) expect(point.y - expanded[index - 1].y).toBeGreaterThanOrEqual(MarketTokenSize)
    }
}

it('keeps narrow-cell stacks below prices and uses the cell width for market movement', () => {
    const cell = { width: 36, height: 96 }
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces([[40, 50, 60, 70]], () => 'white')
    )
    const geometry = marketGeometry(chart, cell)
    const market: StockMarket = { stacks: [] }
    for (const id of ['A', 'B', 'C', 'D', 'E', 'F', 'G']) placeStockMarker(market, id, '0:0')
    for (const token of marketTokenLayout(chart, market, geometry)) {
        expect(token.x - MarketTokenSize / 2).toBeGreaterThanOrEqual(0)
        expect(token.x + MarketTokenSize / 2).toBeLessThanOrEqual(cell.width)
        expect(token.y - MarketTokenSize / 2).toBeGreaterThanOrEqual(20)
        expect(token.y + MarketTokenSize / 2).toBeLessThanOrEqual(cell.height)
    }
    expectSingleOrderedColumn(expandedMarketStack(chart, market, '0:0', geometry), 4 * cell.width)
    const before = marketTokenLayout(chart, market, geometry).find(
        (token) => token.companyId === 'A'
    )!
    placeStockMarker(market, 'A', '0:1')
    const after = marketTokenLayout(chart, market, geometry).find(
        (token) => token.companyId === 'A'
    )!
    expect(after.x - before.x).toBe(cell.width)
})

it('centers one token and stacks two vertically, right of the price, without overlap', () => {
    const chart = new StockMarketChart(createRectangularStockMarketSpaces([[100]], () => 'white'))
    const market: StockMarket = { stacks: [] }
    placeStockMarker(market, 'A', '0:0')
    expect(marketTokenLayout(chart, market)[0]).toMatchObject({
        x: MarketCellWidth / 2,
        y: MarketCellHeight / 2,
        overlapped: false
    })
    placeStockMarker(market, 'B', '0:0')
    const [a, b] = marketTokenLayout(chart, market)
    expect(a.x).toBe(b.x)
    expect(a.x).toBeGreaterThan(MarketCellWidth / 2)
    expect(a.x + MarketTokenSize / 2).toBeLessThanOrEqual(MarketCellWidth)
    expect(b.y - a.y).toBeGreaterThanOrEqual(MarketTokenSize)
    expect(a.z).toBeGreaterThan(b.z)
})
it('fits crowded stacks and expands them into one ordered column, including linear markets', () => {
    for (const prices of [
        [[60, 80, 100, 120]],
        [
            [60, 80],
            [50, 70],
            [40, 60],
            [30, 50]
        ]
    ]) {
        const chart = new StockMarketChart(
            createRectangularStockMarketSpaces(prices, () => 'white')
        )
        const market: StockMarket = { stacks: [] }
        for (const companyId of ['A', 'B', 'C', 'D', 'E', 'F'])
            placeStockMarker(market, companyId, '0:0')
        const compact = marketTokenLayout(chart, market)
        expect(compact.every((item) => item.overlapped)).toBe(true)
        for (const item of compact) {
            expect(item.y - MarketTokenSize / 2).toBeGreaterThanOrEqual(0)
            expect(item.y + MarketTokenSize / 2).toBeLessThanOrEqual(MarketCellHeight)
        }
        expectSingleOrderedColumn(
            expandedMarketStack(chart, market, '0:0'),
            prices[0].length * MarketCellWidth
        )
    }
})
it('keeps stack layer order when a marker arrives in an occupied cell', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces([[80, 100]], () => 'white')
    )
    const market: StockMarket = { stacks: [] }
    placeStockMarker(market, 'A', '0:0')
    placeStockMarker(market, 'B', '0:1')

    placeStockMarker(market, 'A', '0:1')
    const tokens = marketTokenLayout(chart, market)
    expect(tokens.map((item) => item.companyId)).toEqual(['B', 'A'])
    expect(tokens[0].z).toBeGreaterThan(tokens[1].z)
})
it('finds the largest empty lower-right rectangle of a staircase market', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces(
            [
                [100, 110, 120, 130, 140],
                [90, 100, 110, 120, null],
                [80, 90, 100, null, null],
                [70, 80, null, null, null]
            ],
            () => 'white'
        )
    )
    expect(marketLowerRightSpace(chart)).toEqual({
        x: MarketScenePadding + 3 * MarketCellWidth,
        y: MarketScenePadding + 2 * MarketCellHeight,
        width: 2 * MarketCellWidth,
        height: 2 * MarketCellHeight
    })
    expect(
        marketLowerRightSpace(
            new StockMarketChart(createRectangularStockMarketSpaces([[100, 110]], () => 'white'))
        )
    ).toBeUndefined()
})
it('spreads a crowded stack from where the stack sits', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces(
            [
                [100, 110, 120],
                [90, 100, 110],
                [80, 90, 100],
                [70, 80, 90]
            ],
            () => 'white'
        )
    )
    const market: StockMarket = { stacks: [] }
    for (const companyId of ['A', 'B', 'C', 'D']) placeStockMarker(market, companyId, '1:1')
    const stackX = marketTokenLayout(chart, market)[0].x
    expect(expandedMarketStack(chart, market, '1:1').every((point) => point.x === stackX)).toBe(
        true
    )
})

it('sets a set-apart zone off with a gap either side, keeping every cell its full width', () => {
    const cell = { width: 30, height: 96 }
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces([[0, 0, 0, 0, 40, 45]], (_row, column) =>
            column === 0 ? 'red' : column < 4 ? 'orange' : 'white'
        )
    )
    const zones = [
        { color: 'red', name: 'Liquidation', description: '' },
        { color: 'orange', name: 'Acquisition', description: '', setApart: true as const }
    ]
    const geometry = marketGeometry(chart, cell, zones)
    expect(geometry.columnLefts).toEqual([
        0,
        30 + MarketZoneGap,
        60 + MarketZoneGap,
        90 + MarketZoneGap,
        120 + 2 * MarketZoneGap,
        150 + 2 * MarketZoneGap
    ])
    expect(geometry.gapBefore).toEqual([false, true, false, false, true, false])
    expect(geometry.width).toBe(180 + 2 * MarketZoneGap)
    const market: StockMarket = { stacks: [] }
    placeStockMarker(market, 'A', '0:4')
    expect(marketTokenLayout(chart, market, geometry)[0].x).toBe(
        geometry.columnLefts[4] + cell.width / 2
    )
    expect(marketGeometry(chart, cell).columnLefts).toEqual([0, 30, 60, 90, 120, 150])
})

it('wraps a long row onto lines below, each starting at the left, banners only where its zones are', () => {
    const cell = { width: 30, height: 100 }
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces([[0, 10, 20, 30, 40, 50]], (_row, column) =>
            column === 0 ? 'red' : 'white'
        )
    )
    const zones: readonly MarketZone[] = [
        {
            color: 'red',
            name: 'Closing',
            description: 'Closes.',
            banner: { label: 'Closing', shape: 'span' },
            setApart: true
        }
    ]
    const geometry = marketGeometry(chart, cell, zones, { wraps: [4] })
    expect(geometry.columnLines).toEqual([0, 0, 0, 0, 1, 1])
    expect(geometry.columnLefts).toEqual([0, 38, 68, 98, 0, 30])
    expect(geometry.width).toBe(128)
    expect(geometry.linesBannered).toEqual([true, false])
    expect(geometry.lineTops).toEqual([24, 124])
    expect(geometry.sceneHeight).toBe(224)
    expect(marketLowerRightSpace(chart, geometry)).toBeUndefined()

    const market: StockMarket = { stacks: [] }
    placeStockMarker(market, 'A', '0:1')
    placeStockMarker(market, 'B', '0:5')
    const [first, second] = marketTokenLayout(chart, market, geometry)
    expect(second.x - first.x).toBe(geometry.columnLefts[5] - geometry.columnLefts[1])
    expect(second.y - first.y).toBe(geometry.lineTops[1] - geometry.lineTops[0])
})

it('lays an unwrapped market on one line, its spaces below any banners', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces([[40, 50, 60]], () => 'white')
    )
    const geometry = marketGeometry(chart)
    expect(geometry.columnLines).toEqual([0, 0, 0])
    expect(geometry.lineTops).toEqual([0])
    expect(geometry.sceneHeight).toBe(geometry.height)
})

it('keeps rows for waiting companies above and below the spaces, empty or not', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces(
            [
                [60, 70],
                [50, 60]
            ],
            () => 'white'
        )
    )
    const plain = marketGeometry(chart)
    const geometry = marketGeometry(chart, undefined, [], { waitingSides: ['above', 'below'] })
    expect(geometry.lineTops).toEqual([MarketWaitingRowHeight])
    expect(geometry.sceneHeight).toBe(plain.sceneHeight + 2 * MarketWaitingRowHeight)
    expect(marketTokenLayout(chart, { stacks: [] }, geometry, ['A'])).toEqual([])
})

it('draws a waiting company beside its space on the nearer side, off the space’s stack', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces(
            [
                [60, 70],
                [50, 60]
            ],
            () => 'white'
        )
    )
    const geometry = marketGeometry(chart, undefined, [], { waitingSides: ['above', 'below'] })
    const market: StockMarket = { stacks: [] }
    for (const id of ['Waiting', 'Floated']) placeStockMarker(market, id, '0:1')
    placeStockMarker(market, 'Low', '1:0')
    const tokens = marketTokenLayout(chart, market, geometry, ['Waiting', 'Low'])
    const token = (id: string) => tokens.find((entry) => entry.companyId === id)!
    // Alone on its space, the floated company sits where it would with no one waiting.
    expect(token('Floated')).toMatchObject(
        marketTokenLayout(
            chart,
            { stacks: [{ spaceId: '0:1', companyIds: ['Floated'] }] },
            geometry
        )[0]
    )
    expect(token('Waiting')).toMatchObject({
        waiting: 'above',
        x: geometry.columnLefts[1] + MarketCellWidth / 2,
        y: MarketWaitingRowHeight / 2
    })
    expect(token('Low')).toMatchObject({
        waiting: 'below',
        x: geometry.columnLefts[0] + MarketCellWidth / 2,
        y: MarketWaitingRowHeight + 2 * MarketCellHeight + MarketWaitingRowHeight / 2
    })
})

it('stacks companies waiting at one price in one column, the first on top, inside the row', () => {
    const chart = new StockMarketChart(createRectangularStockMarketSpaces([[100]], () => 'white'))
    const geometry = marketGeometry(chart, undefined, [], { waitingSides: ['above'] })
    const market: StockMarket = { stacks: [] }
    for (const id of ['A', 'B', 'C']) placeStockMarker(market, id, '0:0')
    const [a, b, c] = marketTokenLayout(chart, market, geometry, ['A', 'B', 'C'])
    expect(new Set([a.x, b.x, c.x]).size).toBe(1)
    expect(a.y).toBeLessThan(b.y)
    expect(b.y).toBeLessThan(c.y)
    expect(a.z).toBeGreaterThan(b.z)
    expect(a.y - MarketTokenSize / 2).toBeGreaterThanOrEqual(0)
    expect(c.y + MarketTokenSize / 2).toBeLessThanOrEqual(MarketWaitingRowHeight)
})

it('puts a waiting company on the one side with a row', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces([[60], [50]], () => 'white')
    )
    const geometry = marketGeometry(chart, undefined, [], { waitingSides: ['above'] })
    const market: StockMarket = { stacks: [] }
    placeStockMarker(market, 'Low', '1:0')
    expect(marketTokenLayout(chart, market, geometry, ['Low'])[0].waiting).toBe('above')
})

it('finds the lower-right corner below a row of waiting companies', () => {
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces([[60, 70], [50]], () => 'white')
    )
    const plain = marketLowerRightSpace(chart)
    const waiting = marketLowerRightSpace(
        chart,
        marketGeometry(chart, undefined, [], { waitingSides: ['above'] })
    )
    expect(waiting).toEqual({ ...plain, y: (plain?.y ?? 0) + MarketWaitingRowHeight })
})

it('refuses a waiting company where the market has no row beside it', () => {
    const chart = new StockMarketChart(createRectangularStockMarketSpaces([[100]], () => 'white'))
    const market: StockMarket = { stacks: [] }
    placeStockMarker(market, 'A', '0:0')
    expect(() => marketTokenLayout(chart, market, marketGeometry(chart), ['A'])).toThrow()
})

it('draws each section of a market under its name, apart from the one above', () => {
    const cell = { width: 36, height: 88 }
    const chart = new StockMarketChart(
        createRectangularStockMarketSpaces(
            [
                [40, 50, 60, 70],
                [10, 20]
            ],
            () => 'white'
        )
    )
    const sections = [
        { row: 0, name: 'Majors' },
        { row: 1, name: 'Locals' }
    ]
    const geometry = marketGeometry(chart, cell, [], { sections })
    const second = 2 * MarketSectionHeadingHeight + MarketSectionGap + cell.height
    expect(geometry.rowTops).toEqual([MarketSectionHeadingHeight, second])
    expect(geometry.height).toBe(second + cell.height)
    expect(geometry.sceneHeight).toBe(geometry.height)
    expect(marketLowerRightSpace(chart, geometry)).toEqual({
        x: MarketScenePadding + 2 * cell.width,
        y: MarketScenePadding + second,
        width: 2 * cell.width,
        height: cell.height
    })

    const market: StockMarket = { stacks: [] }
    placeStockMarker(market, 'A', '0:0')
    placeStockMarker(market, 'B', '1:0')
    const [major, local] = marketTokenLayout(chart, market, geometry)
    expect(local.x).toBe(major.x)
    expect(local.y - major.y).toBe(geometry.rowTops[1] - geometry.rowTops[0])
    const [expanded] = expandedMarketStack(chart, market, '1:0', geometry)
    expect(expanded.y).toBe(geometry.rowTops[1] + cell.height / 2)
})
