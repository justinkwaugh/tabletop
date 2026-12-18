import { isCallGameAction, type CallGameAction, type GameAction } from '@tabletop/common'
import { isDealHand, isEndHand, isPlayCard, type HandResult } from '@tabletop/coiffeur-jass'
import { actionLine, type Names } from './actionDescription.js'

export type HistoryActionEntry = {
    kind: 'action'
    key: string
    deal?: number
    playerId?: string
    text: string
    // The cards the text names, drawn with their suit signs.
    cardIds?: string[]
    // The first card of a trick, which the history sets apart from what came before.
    leadsTrick?: true
}

export type HistoryCallEntry = {
    kind: 'call'
    key: string
    action: CallGameAction
}

export type HistoryEntry = HistoryActionEntry | HistoryCallEntry

// Newest first; a deal opens its hand.
export function historyEntries(actions: readonly GameAction[], names: Names): HistoryEntry[] {
    let leadNext = true
    const leadsTrick = (action: GameAction): boolean => {
        if (isCallGameAction(action)) {
            return false
        }
        const leads = isPlayCard(action) && leadNext
        leadNext = !isPlayCard(action) || action.metadata?.trickWinnerId !== undefined
        return leads
    }
    return actions
        .flatMap((action): HistoryEntry[] => {
            const leads = leadsTrick(action)
            if (isCallGameAction(action)) {
                return [{ kind: 'call', key: action.id, action }]
            }
            const line = actionLine(action, names)
            if (line === undefined) {
                return []
            }
            const deal = isDealHand(action) ? action.metadata?.deal : undefined
            return [
                {
                    kind: 'action',
                    key: action.id,
                    ...(deal === undefined ? {} : { deal }),
                    ...(action.playerId === undefined ? {} : { playerId: action.playerId }),
                    ...line,
                    ...(leads ? { leadsTrick: true as const } : {})
                }
            ]
        })
        .reverse()
}

// A finished hand, numbered when the history on hand says which deal it was.
export type HandEnd = { hand: number | undefined; result: HandResult }

// Each hand's end by the id of the action that ended it. The first hand has no deal action, so it
// is numbered only when the history is complete.
export function handEnds(
    actions: readonly GameAction[],
    completeHistory: boolean
): Map<string, HandEnd> {
    let hand = completeHistory ? 1 : undefined
    const ends = new Map<string, HandEnd>()
    for (const action of actions) {
        if (isDealHand(action)) {
            hand = action.metadata?.deal
        } else if (isEndHand(action) && action.metadata) {
            ends.set(action.id, { hand, result: action.metadata })
        }
    }
    return ends
}
