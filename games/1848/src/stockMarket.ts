import {
    createRectangularStockMarketSpaces,
    StockMarketChart,
    type StockMarketSpace
} from '@tabletop/18xx'

/**
 * The share price chart: the receivership column on the left, worth nothing, takes a company into
 * receivership (§5.5.1); the 450 space ends the game (§13.1).
 */
const Rows: readonly (readonly number[])[] = [
    [0, 70, 80, 90, 100, 110, 120, 140, 160, 190, 220, 250, 280, 320, 360, 400, 450],
    [0, 60, 70, 80, 90, 100, 110, 130, 150, 180, 210, 240, 270, 310, 350, 390, 440],
    [0, 50, 60, 70, 80, 90, 100, 120, 140, 170, 200, 230, 260, 300],
    [0, 40, 50, 60, 70, 80, 90, 110, 130, 160, 190],
    [0, 30, 40, 50, 60, 70, 80, 100, 120],
    [0, 20, 30, 40, 50, 60, 70]
]

export const ParColumn1848 = 5
export const MarketZones1848 = {
    par: 'par',
    receivership: 'receivership',
    end: 'end',
    plain: 'white',
    bank: 'bank-of-england'
} as const

/**
 * The Bank of England's share price, printed under its loan markers: £70, and the value each
 * loan taken reveals, its sixteenth ending the game (§5.6.1, §13.1).
 */
export const BoePrices1848: readonly number[] = [
    70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180, 195, 210, 225, 240, 260, 280, 300, 320,
    340
]
export const BoeEndLoans1848 = 16

/** The Bank of England's track: a row of its own, apart from the chart, moving only by loans. */
function boeTrack(): StockMarketSpace[] {
    return BoePrices1848.map((price, index) => ({
        id: boeSpaceId1848(index),
        price,
        row: Rows.length,
        column: index,
        color: MarketZones1848.bank,
        moves: Object.fromEntries(
            index + 1 < BoePrices1848.length ? [['right', boeSpaceId1848(index + 1)]] : []
        )
    }))
}

export function boeSpaceId1848(loans: number): string {
    return `boe:${loans}`
}

export const Market1848 = new StockMarketChart([
    ...createRectangularStockMarketSpaces(Rows, (row, column) => {
        if (column === 0) return MarketZones1848.receivership
        if (row === 0 && column === Rows[0].length - 1) return MarketZones1848.end
        if (column === ParColumn1848 && row > 0 && row < 5) return MarketZones1848.par
        return MarketZones1848.plain
    }),
    ...boeTrack()
])

/** The receivership space at the left of a row of the chart (§5.5.1). */
export function receivershipSpaceId1848(row: number): string {
    return `${row}:0`
}

export const EndSpaceId1848 = `0:${Rows[0].length - 1}`
