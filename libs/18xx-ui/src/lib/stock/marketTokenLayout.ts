import type { StockMarket, StockMarketChart, StockMarketStack } from '@tabletop/18xx'
import { assert, type BoundingBox, type Point } from '@tabletop/common'
import type { MarketSection, MarketZone } from '../session/titlePresentation.js'

export const MarketCellWidth = 62
export const MarketCellHeight = 68
export type MarketCellDimensions = Pick<BoundingBox, 'width' | 'height'> & {
    /** How far each column starts from the last, less than the width where spaces overlap, as on a zig-zag track. */
    step?: number
}
export const DefaultMarketCell: MarketCellDimensions = {
    width: MarketCellWidth,
    height: MarketCellHeight
}
export const MarketTokenSize = 26
export const MarketScenePadding = 6
export const MarketZoneBannerHeight = 24
/** The row naming a section of the market, above its spaces. */
export const MarketSectionHeadingHeight = 20
/** The space between one section of the market and the next one's name. */
export const MarketSectionGap = 14
/** A title's marker hung as a tab under the market's spaces. */
export const MarketTabHeight = 14
/**
 * A row above or below the market's spaces for companies drawn beside their space rather than on
 * it, such as those whose token has yet to enter the market; tall enough to show two tokens
 * stacked at one price.
 */
export const MarketWaitingRowHeight = MarketTokenSize + 22
export type MarketSide = 'above' | 'below'
/** The companies a table draws beside their space, the sides with a row, and what they hold. */
export type MarketWaiting = {
    companyIds: readonly string[]
    /** The sides of the market with a row, kept whether or not a company waits there. */
    sides: readonly MarketSide[]
    /** What the rows hold, said at their start and in each waiting token's name. */
    label: string
}
/** Where a company's token is drawn, in unscaled scene pixels. */
export type MarketTokenPlacement = {
    companyId: string
    spaceId: string
    x: number
    y: number
    z: number
    overlapped: boolean
    /** The row beside its space the token waits in, when it is not on the market. */
    waiting?: MarketSide
}
/** The space either side of a set-apart zone's columns. */
export const MarketZoneGap = 8
// Stacked tokens sit against the cell's right edge, clear of the price at the upper left.
const MarketStackInset = 4

/** Where the market's columns and rows fall, in unscaled scene pixels. */
export interface MarketGeometry {
    readonly cell: MarketCellDimensions
    /** Each column's left edge within its line. */
    readonly columnLefts: readonly number[]
    /** Whether a gap comes before each column, either side of a set-apart zone's columns. */
    readonly gapBefore: readonly boolean[]
    readonly rows: number
    /** How far each row starts below its line's top. */
    readonly rowTops: readonly number[]
    /** The height each row keeps above its spaces, where a section's name heads it. */
    readonly rowHeadings: readonly number[]
    /** The widest line's width. */
    readonly width: number
    /** The height of one line's spaces, with its section names. */
    readonly height: number
    /** The height of each line's tab row, 0 without one. */
    readonly tabHeight: number
    /** Each line's rows of waiting companies, above and below its spaces. */
    readonly waitingSides: readonly MarketSide[]
    /** The line each column is drawn on, the first unless the market wraps. */
    readonly columnLines: readonly number[]
    /** Whether each line has a row of zone banners above its spaces. */
    readonly linesBannered: readonly boolean[]
    /** How far each line's spaces start below the scene's top, past its banners and earlier lines. */
    readonly lineTops: readonly number[]
    /** The height of every line with its banners and tabs. */
    readonly sceneHeight: number
}

export interface MarketLayoutOptions {
    /** The columns that start a new line, each line drawn below the last. */
    readonly wraps?: readonly number[]
    /** Whether each line has a row of the title's marker tabs below its spaces. */
    readonly tabs?: boolean
    /** The sides of each line with a row of companies waiting beside their space. */
    readonly waitingSides?: readonly MarketSide[]
    /** The markets drawn apart, each under its name. */
    readonly sections?: readonly MarketSection[]
}

export function marketGeometry(
    chart: StockMarketChart,
    cell = DefaultMarketCell,
    zones: readonly MarketZone[] = [],
    { wraps = [], tabs = false, waitingSides = [], sections = [] }: MarketLayoutOptions = {}
): MarketGeometry {
    const columns = Math.max(...chart.spaces.map((space) => space.column)) + 1
    const rows = Math.max(...chart.spaces.map((space) => space.row)) + 1
    const columnLines = Array.from(
        { length: columns },
        (_, column) => wraps.filter((wrap) => wrap > 0 && wrap <= column).length
    )
    const startsLine = (column: number) =>
        column === 0 || columnLines[column] !== columnLines[column - 1]
    const apartColors = new Set(zones.filter((zone) => zone.setApart).map((zone) => zone.color))
    const groups = Array.from(
        { length: columns },
        (_, column) =>
            chart.spaces.find((space) => space.column === column && apartColors.has(space.color))
                ?.color
    )
    const gapBefore = groups.map(
        (group, column) => !startsLine(column) && group !== groups[column - 1]
    )
    const step = cell.step ?? cell.width
    const lineWidths: number[] = []
    let left = 0
    const columnLefts = gapBefore.map((gap, column) => {
        if (startsLine(column)) left = 0
        if (gap) left += MarketZoneGap
        const columnLeft = left
        left += step
        lineWidths[columnLines[column]] = columnLeft + cell.width
        return columnLeft
    })
    const rowHeadings = Array.from({ length: rows }, (_, row) =>
        sections.some((section) => section.row === row)
            ? MarketSectionHeadingHeight + (row > 0 ? MarketSectionGap : 0)
            : 0
    )
    let height = 0
    const rowTops = rowHeadings.map((heading) => {
        const rowTop = height + heading
        height = rowTop + cell.height
        return rowTop
    })
    const bannerColors = new Set(zones.filter((zone) => zone.banner).map((zone) => zone.color))
    const linesBannered = lineWidths.map((_, line) =>
        chart.spaces.some(
            (space) => columnLines[space.column] === line && bannerColors.has(space.color)
        )
    )
    const lineTops: number[] = []
    let top = 0
    for (const bannered of linesBannered) {
        top += bannered ? MarketZoneBannerHeight : 0
        top += waitingSides.includes('above') ? MarketWaitingRowHeight : 0
        lineTops.push(top)
        top += height + (tabs ? MarketTabHeight : 0)
        top += waitingSides.includes('below') ? MarketWaitingRowHeight : 0
    }
    return {
        cell,
        columnLefts,
        gapBefore,
        rows,
        rowTops,
        rowHeadings,
        width: Math.max(...lineWidths),
        height,
        tabHeight: tabs ? MarketTabHeight : 0,
        waitingSides,
        columnLines,
        linesBannered,
        lineTops,
        sceneHeight: top
    }
}

/**
 * The largest empty rectangle in the market's lower-right corner, in unscaled scene pixels, or
 * undefined when the bottom row reaches the last column or the market wraps.
 */
export function marketLowerRightSpace(
    chart: StockMarketChart,
    geometry = marketGeometry(chart)
): BoundingBox | undefined {
    const { columnLefts, rows, rowTops, lineTops } = geometry
    if (lineTops.length > 1) return undefined
    let firstEmptyColumn = 0
    let largest: BoundingBox | undefined
    for (let top = rows - 1; top >= 0; top--) {
        const occupied = chart.spaces.filter((space) => space.row === top)
        firstEmptyColumn = Math.max(firstEmptyColumn, ...occupied.map((space) => space.column + 1))
        if (firstEmptyColumn >= columnLefts.length) break
        const space = {
            x: MarketScenePadding + columnLefts[firstEmptyColumn],
            y: MarketScenePadding + lineTops[0] + rowTops[top],
            width: geometry.width - columnLefts[firstEmptyColumn],
            height: geometry.height - rowTops[top]
        }
        if (!largest || space.width * space.height > largest.width * largest.height) largest = space
    }
    return largest
}

function stackOffsetX(count: number, cell: MarketCellDimensions) {
    return count > 1 && cell.width >= 50
        ? cell.width - MarketStackInset - MarketTokenSize / 2
        : cell.width / 2
}

/** The market without the waiting companies, and the waiting companies' stacks. */
export function splitWaitingCompanies(
    market: StockMarket,
    waiting: readonly string[]
): { onMarket: StockMarket; waitingStacks: StockMarketStack[] } {
    const part = (keep: (companyId: string) => boolean) =>
        market.stacks
            .map((stack) => ({ ...stack, companyIds: stack.companyIds.filter(keep) }))
            .filter((stack) => stack.companyIds.length > 0)
    return {
        onMarket: { stacks: part((companyId) => !waiting.includes(companyId)) },
        waitingStacks: part((companyId) => waiting.includes(companyId))
    }
}

/** The side a company waits on beside its space: the nearer edge with a waiting row. */
export function waitingSide(geometry: MarketGeometry, row: number): MarketSide {
    const { waitingSides, rows } = geometry
    assert(waitingSides.length > 0, 'Waiting companies need a row beside the market')
    const nearer: MarketSide = row < rows / 2 ? 'above' : 'below'
    return waitingSides.includes(nearer) ? nearer : waitingSides[0]
}

export function marketTokenLayout(
    chart: StockMarketChart,
    market: StockMarket,
    geometry = marketGeometry(chart),
    waiting: readonly string[] = []
): MarketTokenPlacement[] {
    const { cell, columnLefts, columnLines, lineTops, rowTops } = geometry
    const topInset = cell.width < 50 ? 20 : MarketStackInset
    const tokenHeight = cell.height - topInset - MarketStackInset
    const { onMarket, waitingStacks } = splitWaitingCompanies(market, waiting)
    // One column, as on the market: side by side, a shared price read as two.
    const waitingTokens = waitingStacks.flatMap((stack) => {
        const space = chart.space(stack.spaceId)
        const count = stack.companyIds.length
        const step =
            count > 1
                ? Math.min(
                      MarketTokenSize + 2,
                      (MarketWaitingRowHeight - 2 * MarketStackInset - MarketTokenSize) /
                          (count - 1)
                  )
                : 0
        const lineTop = lineTops[columnLines[space.column]]
        const side = waitingSide(geometry, space.row)
        const rowMiddle =
            side === 'above'
                ? lineTop - MarketWaitingRowHeight / 2
                : lineTop + geometry.height + geometry.tabHeight + MarketWaitingRowHeight / 2
        return stack.companyIds.map((companyId, index) => ({
            companyId,
            spaceId: space.id,
            x: columnLefts[space.column] + cell.width / 2,
            y: rowMiddle + (index - (count - 1) / 2) * step,
            z: count - index,
            overlapped: false,
            waiting: side
        }))
    })
    const placed = onMarket.stacks.flatMap((stack) => {
        const space = chart.space(stack.spaceId)
        const step =
            stack.companyIds.length > 1
                ? Math.min(
                      MarketTokenSize + 2,
                      (tokenHeight - MarketTokenSize) / (stack.companyIds.length - 1)
                  )
                : 0
        const x = stackOffsetX(stack.companyIds.length, cell)
        return stack.companyIds.map((companyId, index) => ({
            companyId,
            spaceId: space.id,
            x: columnLefts[space.column] + x,
            y:
                lineTops[columnLines[space.column]] +
                rowTops[space.row] +
                topInset +
                tokenHeight / 2 +
                (index - (stack.companyIds.length - 1) / 2) * step,
            z: stack.companyIds.length - index,
            overlapped: step < MarketTokenSize && stack.companyIds.length > 1
        }))
    })
    return [...placed, ...waitingTokens]
}

/**
 * A hovered stack fanned out as one column in stack order, which is its operating order; a column
 * taller than the market starts at its top and extends below it.
 */
export function expandedMarketStack(
    chart: StockMarketChart,
    market: StockMarket,
    spaceId: string,
    geometry = marketGeometry(chart)
): Point[] {
    const { cell, columnLefts, columnLines, lineTops, rowTops, width, height } = geometry
    const count = market.stacks.find((stack) => stack.spaceId === spaceId)?.companyIds.length ?? 0
    const space = chart.space(spaceId)
    const step = MarketTokenSize + 4
    const span = Math.max(0, count - 1) * step
    const radius = MarketTokenSize / 2
    const x = Math.max(
        radius,
        Math.min(width - radius, columnLefts[space.column] + stackOffsetX(count, cell))
    )
    const top = lineTops[columnLines[space.column]]
    const y = Math.max(
        top + radius,
        Math.min(
            top + height - radius - span,
            top + rowTops[space.row] + cell.height / 2 - span / 2
        )
    )
    return Array.from({ length: count }, (_, index) => ({ x, y: y + index * step }))
}
