import { StockMarketChart, type StockMarketSpace } from '@tabletop/18xx'
import type { PhaseId1839 } from './trains.js'

/** The major and local markets, each one row (§13.1). */
const MajorPrices = [
    40, 43, 47, 51, 56, 61, 67, 74, 82, 91, 101, 113, 126, 141, 159, 179, 202, 227, 254, 300
]
const LocalPrices = [10, 13, 16, 20, 25, 31, 38, 46, 55, 65]

/** Major pars by price, and the phase each is open until (§13.1, Table 4.1). */
const MajorPars: Readonly<Record<number, { color: string; until?: PhaseId1839 }>> = {
    67: { color: 'par-brown' },
    74: { color: 'par-blue', until: 'light-brown' },
    82: { color: 'par-yellow', until: 'blue' }
}
const LocalPars: readonly number[] = [20, 31, 46]
/** The price the yellow and brown privates' locals par at (§14.2.3). */
export const ConvertedParPrice1839 = 25

export const MarketZones1839 = {
    parBrown: 'par-brown',
    parBlue: 'par-blue',
    parYellow: 'par-yellow',
    parLocal: 'par-local',
    converted: 'par-converted',
    end: 'end',
    plain: 'white'
} as const

export type Market1839Id = 'major' | 'local'

type MarketRow = {
    id: Market1839Id
    prices: readonly number[]
    color(price: number): string
}

const EndPrice = 300

const Rows: readonly MarketRow[] = [
    {
        id: 'major',
        prices: MajorPrices,
        color: (price) =>
            price === EndPrice
                ? MarketZones1839.end
                : (MajorPars[price]?.color ?? MarketZones1839.plain)
    },
    {
        id: 'local',
        prices: LocalPrices,
        color: (price) =>
            LocalPars.includes(price)
                ? MarketZones1839.parLocal
                : price === ConvertedParPrice1839
                  ? MarketZones1839.converted
                  : MarketZones1839.plain
    }
]

function spaceId(row: MarketRow['id'], price: number): string {
    return `${row}:${price}`
}

/**
 * Markers move left and right along their own market; the family's rises and falls, up and down,
 * are the same moves.
 */
export const Market1839 = new StockMarketChart(
    Rows.flatMap(({ id, prices, color }, row) =>
        prices.map((price, column): StockMarketSpace => {
            const left = column > 0 ? spaceId(id, prices[column - 1]) : undefined
            const right = column + 1 < prices.length ? spaceId(id, prices[column + 1]) : undefined
            return {
                id: spaceId(id, price),
                price,
                row,
                column,
                color: color(price),
                moves: {
                    ...(left ? { left, down: left } : {}),
                    ...(right ? { right, up: right } : {})
                }
            }
        })
    )
)

export const EndSpaceId1839 = spaceId('major', EndPrice)
export const ConvertedParSpaceId1839 = spaceId('local', ConvertedParPrice1839)

/** Every price each kind of company may par at, with the phase it closes in if any (§13.1). */
export const MajorParSpaces1839: readonly { spaceId: string; until?: PhaseId1839 }[] =
    Object.entries(MajorPars).map(([price, { until }]) => ({
        spaceId: spaceId('major', Number(price)),
        ...(until ? { until } : {})
    }))
export const LocalParSpaceIds1839: readonly string[] = LocalPars.map((price) =>
    spaceId('local', price)
)

/** The chart row each market is, the majors' above the locals'. */
export function marketRow(id: Market1839Id): number {
    return Rows.findIndex((row) => row.id === id)
}

/** Whether a market space is on the major market. */
export function isMajorSpace(id: string): boolean {
    return id.startsWith('major:')
}
