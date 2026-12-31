import { MachineState, type Auction } from '@tabletop/vira'
import { bidText } from './contractText.js'

// What a seat's standing is read from.
export type StandingTable = {
    readonly machineState: MachineState
    readonly declarerId?: string
    readonly auction: Auction
}

export type SeatStanding = { text: string; declarer: boolean }

// Where a player stands: in the auction, their bid or their pass; then the declarer and the two
// defenders, as Coiffeur and Königrufen mark them.
export function seatStanding(table: StandingTable, playerId: string): SeatStanding | undefined {
    if (table.machineState === MachineState.Bidding) {
        const { passedIds, high } = table.auction
        if (passedIds.includes(playerId)) {
            return { text: 'Passed', declarer: false }
        }
        return high?.playerId === playerId
            ? { text: bidText(high.bid), declarer: false }
            : undefined
    }
    if (table.declarerId === undefined) {
        return undefined
    }
    return table.declarerId === playerId
        ? { text: 'Declarer', declarer: true }
        : { text: 'Defender', declarer: false }
}
