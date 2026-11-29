import {
    RAILROAD_IDS,
    cubesLeft,
    generalDividendPerShare,
    railroadDefinition,
    railroadIncome,
    sharesSold,
    type HydratedWabashGameState,
    type RailroadId
} from '@tabletop/wabash-cannonball'

export type LedgerView = {
    open: boolean
    treasury: number
    income: number
    dividend: number | undefined
    ownerIds: string[]
    unsold: number
    cubesLeft: number
}

// A railroad's ledger, as figures only: the dividend is what a share pays now, if any is sold.
export function ledgerView(state: HydratedWabashGameState, railroadId: RailroadId): LedgerView {
    const railroad = state.railroad(railroadId)
    const sold = sharesSold(railroad)
    return {
        open: state.isOpen(railroadId),
        treasury: railroad.treasury,
        income: railroadIncome(state, railroadId),
        dividend: sold > 0 ? generalDividendPerShare(state, railroadId) : undefined,
        ownerIds: [...railroad.owners],
        unsold: railroadDefinition(railroadId).shares - sold,
        cubesLeft: cubesLeft(railroad)
    }
}

export const INCOME_TRACK_TOP = 50

export type IncomeCell = { value: number; railroadIds: RailroadId[] }
export type IncomeTrackView = {
    cells: IncomeCell[]
    over: { railroadId: RailroadId; income: number }[]
}

// Each open railroad's marker on the income track 1-50; an income past it shows as a number.
export function incomeTrack(state: HydratedWabashGameState): IncomeTrackView {
    const incomes = RAILROAD_IDS.filter((railroadId) => state.isOpen(railroadId)).map(
        (railroadId) => ({ railroadId, income: railroadIncome(state, railroadId) })
    )
    return {
        cells: Array.from({ length: INCOME_TRACK_TOP }, (_, index) => ({
            value: index + 1,
            railroadIds: incomes
                .filter((entry) => entry.income === index + 1)
                .map((entry) => entry.railroadId)
        })),
        over: incomes.filter((entry) => entry.income > INCOME_TRACK_TOP)
    }
}
