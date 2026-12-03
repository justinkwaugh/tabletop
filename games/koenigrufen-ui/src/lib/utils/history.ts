import { isCallGameAction, type CallGameAction, type GameAction } from '@tabletop/common'
import { isDealHand, isPlayCard } from '@tabletop/koenigrufen'
import { describeAction, type Names } from './actionDescription.js'
import type { CardStyle } from './cardStyle.js'

export type HistoryActionEntry = {
    kind: 'action'
    key: string
    deal?: number
    playerId?: string
    text: string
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
export function historyEntries(
    actions: readonly GameAction[],
    names: Names,
    style: CardStyle
): HistoryEntry[] {
    // Whether the next card played leads a trick: any card but one following a card of an unfinished
    // trick. Unknown, so false, before the first action read.
    let leadNext = false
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
            const text = describeAction(action, names, style)
            if (text === undefined) {
                return []
            }
            const deal = isDealHand(action) ? action.metadata?.deal : undefined
            return [
                {
                    kind: 'action',
                    key: action.id,
                    ...(deal === undefined ? {} : { deal }),
                    ...(action.playerId === undefined ? {} : { playerId: action.playerId }),
                    text,
                    ...(leads ? { leadsTrick: true as const } : {})
                }
            ]
        })
        .reverse()
}
