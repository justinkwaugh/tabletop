import { MachineState, type Contract, type Declaration } from '@tabletop/coiffeur-jass'
import type { CardNames } from './cardFaces.js'
import { playedText } from './contractText.js'

// What a player's standing is read from.
export type StandingTable = {
    readonly machineState: MachineState
    readonly passedIds: readonly string[]
    readonly declarerId?: string
    readonly contract?: Contract
    readonly declaration?: Declaration
    chooserId(): string
}

// While a hand is played, the declarer plays against the two others.
export function isDeclarer(table: StandingTable, playerId: string): boolean {
    return table.machineState === MachineState.Playing && table.declarerId === playerId
}

// When everyone has passed the choice comes back to the first player, who is in the barrel.
function isInBarrel(table: StandingTable, playerId: string): boolean {
    return (
        table.machineState === MachineState.ChoosingContract &&
        table.passedIds.includes(playerId) &&
        table.chooserId() === playerId
    )
}

export function hasPassed(table: StandingTable, playerId: string): boolean {
    return (
        table.machineState === MachineState.ChoosingContract &&
        table.passedIds.includes(playerId) &&
        table.chooserId() !== playerId
    )
}

// Where a player stands now: their part in choosing the contract, then their side of it.
export function standingOf(
    table: StandingTable,
    playerId: string,
    cards: CardNames
): string | undefined {
    if (isInBarrel(table, playerId)) {
        return 'In the barrel'
    }
    if (hasPassed(table, playerId)) {
        return 'Passed'
    }
    if (table.machineState !== MachineState.Playing || !table.contract || !table.declaration) {
        return undefined
    }
    return isDeclarer(table, playerId)
        ? `Declarer · ${playedText(table.contract, table.declaration, cards)}`
        : 'Defender'
}
