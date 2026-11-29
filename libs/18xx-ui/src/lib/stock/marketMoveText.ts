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
