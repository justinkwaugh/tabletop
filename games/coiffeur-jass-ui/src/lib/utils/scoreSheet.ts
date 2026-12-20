import {
    ContractValues,
    type Contract,
    type RowSettlement,
    type SlateCell
} from '@tabletop/coiffeur-jass'

type SheetPlayer = {
    readonly playerId: string
    readonly slate: readonly SlateCell[]
    readonly sticks: number
    readonly potatoes: number
}

export type Tally = { readonly sticks: number; readonly potatoes: number }

export type ScoreSheetRow = {
    contract: Contract
    value: number
    // Each player's cell, once they have played the contract.
    cells: Record<string, SlateCell | undefined>
    // Who took the row's sticks and potatoes, once it has paid.
    settlement?: RowSettlement
    // Every player has played it and its scores tie, so it pays after the last deal.
    tied: boolean
}

export type ScoreSheet = {
    rows: ScoreSheetRow[]
    // Each player's sticks and potatoes from matches and hands without a trick.
    match: Record<string, Tally>
    totals: Record<string, Tally>
}

export function scoreSheet(
    contracts: readonly Contract[],
    players: readonly SheetPlayer[],
    settled: readonly RowSettlement[]
): ScoreSheet {
    const rows = contracts.map((contract) => {
        const settlement = settled.find((row) => row.contract === contract)
        const cells = Object.fromEntries(
            players.map((player) => [
                player.playerId,
                player.slate.find((cell) => cell.contract === contract)
            ])
        )
        const complete = Object.values(cells).every((cell) => cell !== undefined)
        return {
            contract,
            value: ContractValues[contract],
            cells,
            ...(settlement === undefined ? {} : { settlement }),
            tied: complete && settlement === undefined
        }
    })
    return {
        rows,
        match: Object.fromEntries(
            players.map((player) => {
                const rows = rowTally(settled, player.playerId)
                return [
                    player.playerId,
                    {
                        sticks: player.sticks - rows.sticks,
                        potatoes: player.potatoes - rows.potatoes
                    }
                ]
            })
        ),
        totals: Object.fromEntries(
            players.map((player) => [
                player.playerId,
                { sticks: player.sticks, potatoes: player.potatoes }
            ])
        )
    }
}

function rowTally(settled: readonly RowSettlement[], playerId: string): Tally {
    return settled.reduce(
        (sum, row) => {
            const award = rowAward(row, playerId)
            return {
                sticks: sum.sticks + Math.max(award, 0),
                potatoes: sum.potatoes + Math.max(-award, 0)
            }
        },
        { sticks: 0, potatoes: 0 }
    )
}

// What a settled row paid a player: its value in sticks to the highest, in potatoes to the lowest.
export function rowAward(row: RowSettlement, playerId: string): number {
    const value = ContractValues[row.contract]
    if (row.highId === playerId) {
        return value
    }
    return row.lowId === playerId ? -value : 0
}

export function rowTallyOf(row: RowSettlement, playerId: string): Tally {
    const award = rowAward(row, playerId)
    return { sticks: Math.max(award, 0), potatoes: Math.max(-award, 0) }
}
