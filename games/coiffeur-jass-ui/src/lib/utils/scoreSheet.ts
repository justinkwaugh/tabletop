import {
    ContractValues,
    netScore,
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

export type ScoreSheetRow = {
    contract: Contract
    value: number
    // Each player's cell, once they have played the contract.
    cells: Record<string, SlateCell | undefined>
    // Who took the row's sticks and potatoes, once the sheet is settled.
    settlement?: RowSettlement
}

export type ScoreSheet = {
    rows: ScoreSheetRow[]
    // Each player's net sticks from matches and hands without a trick.
    match: Record<string, number>
    totals: Record<string, number>
}

// The score sheet comes from State, and the settlement from the action that settled it.
export function scoreSheet(
    contracts: readonly Contract[],
    players: readonly SheetPlayer[],
    settlement: readonly RowSettlement[] | undefined
): ScoreSheet {
    const rows = contracts.map((contract) => {
        const settled = settlement?.find((row) => row.contract === contract)
        return {
            contract,
            value: ContractValues[contract],
            cells: Object.fromEntries(
                players.map((player) => [
                    player.playerId,
                    player.slate.find((cell) => cell.contract === contract)
                ])
            ),
            ...(settled === undefined ? {} : { settlement: settled })
        }
    })
    return {
        rows,
        match: Object.fromEntries(
            players.map((player) => [
                player.playerId,
                netScore(player) - settledNet(settlement ?? [], player.playerId)
            ])
        ),
        totals: Object.fromEntries(players.map((player) => [player.playerId, netScore(player)]))
    }
}

function settledNet(settlement: readonly RowSettlement[], playerId: string): number {
    return settlement.reduce((sum, row) => sum + rowAward(row, playerId), 0)
}

// What a settled row paid a player: its value in sticks to the highest, in potatoes to the lowest.
export function rowAward(row: RowSettlement, playerId: string): number {
    if (row.highId === playerId) {
        return row.value
    }
    return row.lowId === playerId ? -row.value : 0
}
