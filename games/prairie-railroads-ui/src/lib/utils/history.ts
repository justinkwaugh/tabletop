import {
    ActionSource,
    isCallGameAction,
    type CallGameAction,
    type GameAction
} from '@tabletop/common'
import {
    isAwardShare,
    isBuildTrack,
    isDrawCard,
    isPassBid,
    isPlaceBid,
    isPlayCard,
    type RailroadId
} from '@tabletop/prairie-railroads'
import { actionSale } from './describeAction.js'

export type HistoryTurn = {
    kind: 'turn'
    key: string
    playerId: string
    actions: GameAction[]
}

export type HistoryOffering = {
    kind: 'offering'
    key: string
    railroadId?: RailroadId
    actions: GameAction[]
}

// A game called, conceded or ended for stalling: the platform's action, standing alone.
export type HistoryCall = {
    kind: 'call'
    key: string
    action: CallGameAction
}

export type HistoryEntry = HistoryTurn | HistoryOffering | HistoryCall

// Groups actions oldest first: each initial offering with the free segment that follows it, then
// each turn under the card its player played or drew, with everything the card set off. A call
// that ends the game is an entry of its own.
export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    let open: HistoryTurn | HistoryOffering | undefined
    for (const action of actions) {
        if (isCallGameAction(action)) {
            entries.push({ kind: 'call', key: action.id, action })
            open = undefined
            continue
        }
        if ((isPlayCard(action) || isDrawCard(action)) && action.playerId) {
            open = { kind: 'turn', key: action.id, playerId: action.playerId, actions: [action] }
            entries.push(open)
            continue
        }
        // A bid or an award after an offering's sale opens the next offering, even when no free
        // segment closed the last one.
        const nextAuction =
            open?.kind === 'offering' &&
            open.railroadId !== undefined &&
            (isPlaceBid(action) || isPassBid(action) || isAwardShare(action))
        if (!open || nextAuction) {
            open = { kind: 'offering', key: action.id, actions: [] }
            entries.push(open)
        }
        open.actions.push(action)
        if (open.kind === 'offering') {
            // An offering is named by its sale, or by its free build when the history shown
            // starts after the sale.
            open.railroadId ??=
                actionSale(action)?.railroadId ??
                (isBuildTrack(action) ? action.railroadId : undefined)
            if (isBuildTrack(action)) {
                open = undefined
            }
        }
    }
    return entries
}

export function entryActions(entry: HistoryEntry): GameAction[] {
    return entry.kind === 'call' ? [entry.action] : entry.actions
}

// History View stops on player actions, so the state it shows is the last player action's,
// with the system actions it set off; before any player action, every action so far.
export function viewedStep(actions: readonly GameAction[]): GameAction[] {
    const shown = actions.findLastIndex((action) => action.source === ActionSource.User)
    return actions.slice(Math.max(shown, 0))
}
