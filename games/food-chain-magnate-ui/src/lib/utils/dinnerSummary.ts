import type { DinnerReport } from '@tabletop/food-chain-magnate'

export type ChainTakings = {
    playerId: string
    houses: number[]
    total: number
    parts: { label: string; amount: number }[]
}

export type DinnerSummary = {
    chains: ChainTakings[]
    unserved: number[]
}

export function dinnerSummary(report: DinnerReport, reader?: string): DinnerSummary {
    const chains = report.earnings.map((earning) => ({
        playerId: earning.playerId,
        houses: report.sales
            .filter((sale) => sale.playerId === earning.playerId)
            .map((sale) => sale.house),
        total: earning.sales + earning.tips + earning.cfoBonus,
        parts: [
            { label: 'sales', amount: earning.sales },
            { label: 'tips', amount: earning.tips },
            { label: 'CFO', amount: earning.cfoBonus }
        ].filter((part) => part.amount !== 0)
    }))
    return {
        chains: [
            ...chains.filter((chain) => chain.playerId === reader),
            ...chains.filter((chain) => chain.playerId !== reader)
        ],
        unserved: report.sales
            .filter((sale) => sale.playerId === undefined)
            .map((sale) => sale.house)
    }
}

export function dinnerQuiet(report: DinnerReport): boolean {
    return (
        report.sales.length === 0 &&
        report.earnings.every(
            (earning) => earning.sales === 0 && earning.tips === 0 && earning.cfoBonus === 0
        ) &&
        report.bankBroke === 0 &&
        report.bankrupt.length === 0 &&
        report.cfosLetGo.length === 0
    )
}
