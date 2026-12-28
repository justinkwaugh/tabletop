import { isCallGameAction, type CallGameAction, type GameAction } from '@tabletop/common'
import { isDealHand, isEndHand, isPlayCard, type HandResult } from '@tabletop/vira'
import { actionLine, type Names } from './actionDescription.js'

export type HistoryActionEntry = {
    kind: 'action'
    key: string
    deal?: number
    playerId?: string
    text: string
    // The cards the text names, drawn as small cards.
    cardIds?: string[]
    // A hand's end, which opens that hand's summary.
    handResult?: HandResult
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
    consultable?: ReadonlySet<string>
): HistoryEntry[] {
    let leadNext = true
    const leadsTrick = (action: GameAction): boolean => {
        if (isDealHand(action)) {
            leadNext = true
        }
        const leads = isPlayCard(action) && leadNext
        if (isPlayCard(action)) {
            leadNext = action.metadata?.trickWinnerId !== undefined
        }
        return leads
    }
    return actions
        .flatMap((action): HistoryEntry[] => {
            const leads = leadsTrick(action)
            if (isCallGameAction(action)) {
                return [{ kind: 'call', key: action.id, action }]
            }
            const line = actionLine(action, names, consultable)
            if (line === undefined) {
                return []
            }
            const deal = isDealHand(action) ? action.metadata?.deal : undefined
            const handResult = isEndHand(action) ? action.metadata : undefined
            return [
                {
                    kind: 'action',
                    key: action.id,
                    ...(deal === undefined ? {} : { deal }),
                    ...(action.playerId === undefined ? {} : { playerId: action.playerId }),
                    ...line,
                    ...(handResult === undefined ? {} : { handResult }),
                    ...(leads ? { leadsTrick: true as const } : {})
                }
            ]
        })
        .reverse()
}
