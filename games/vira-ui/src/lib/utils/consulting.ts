import type { GameAction } from '@tabletop/common'
import { isDealHand, isDiscard, isExchange, MachineState } from '@tabletop/vira'
import { awaitsFirstLead, type LeadTable } from './firstLead.js'

// Gallardo: a player may consult the cards they discarded, and those they drew, until the
// first card is led; nobody else ever sees them.
const BeforePlay: readonly MachineState[] = [
    MachineState.NamingTrump,
    MachineState.TakingStock,
    MachineState.Discarding,
    MachineState.Exchanging,
    MachineState.Deciding,
    MachineState.ShowingHand,
    MachineState.OpponentsExchanging
]

export function mayConsultDiscards(table: LeadTable): boolean {
    return BeforePlay.includes(table.machineState) || awaitsFirstLead(table)
}

// The viewer's own exchanges and discards in the hand being played, whose cards they may still
// look at: none once the first card is led, nor in History View.
export function consultableActionIds(
    actions: readonly GameAction[],
    viewerId: string | undefined,
    consulting: boolean
): ReadonlySet<string> {
    if (!consulting || viewerId === undefined) {
        return new Set()
    }
    const handStart = Math.max(0, actions.findLastIndex(isDealHand))
    return new Set(
        actions
            .slice(handStart)
            .filter(
                (action) =>
                    (isExchange(action) || isDiscard(action)) && action.playerId === viewerId
            )
            .map((action) => action.id)
    )
}
