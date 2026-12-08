import type { StockMarketChart, StockMarketMove } from '@tabletop/18xx'
import { counted } from '../presentation/count.js'

export function marketMoveText(
    chart: StockMarketChart,
    {
        fromMarketSpaceId,
        toMarketSpaceId,
        steps
    }: Pick<StockMarketMove, 'fromMarketSpaceId' | 'toMarketSpaceId' | 'steps'>,
    formatPrice: (price: number) => string | number = (price) => price
): string {
    const from = formatPrice(chart.space(fromMarketSpaceId).price)
    const to = formatPrice(chart.space(toMarketSpaceId).price)
    return `${from} → ${to}${steps ? ` (${counted(steps, 'step')})` : ''}`
}

/** One move from the first move's start to the last's end, its steps summed, as loans taken in a row make. */
export function combinedMarketMove(moves: readonly StockMarketMove[]): StockMarketMove | undefined {
    const first = moves[0]
    const last = moves.at(-1)
    if (!first || !last) return undefined
    const steps = moves.every((move) => move.steps !== undefined)
        ? moves.reduce((sum, move) => sum + (move.steps ?? 0), 0)
        : undefined
    return {
        companyId: first.companyId,
        fromMarketSpaceId: first.fromMarketSpaceId,
        toMarketSpaceId: last.toMarketSpaceId,
        ...(steps === undefined ? {} : { steps })
    }
}
