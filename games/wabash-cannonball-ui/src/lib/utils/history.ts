import { ActionSource, isCallGameAction, type GameAction } from '@tabletop/common'
import {
    Decision,
    isAwardShare,
    isCapitalize,
    isDevelop,
    isExpand,
    isOpenWabash,
    isPassBid,
    isPayChicagoDividend,
    isPayGeneralDividends,
    isPlaceBid,
    type RailroadId
} from '@tabletop/wabash-cannonball'

// One opening auction: its bids, passes and the share awarded.
export type HistoryAuction = {
    kind: 'auction'
    key: string
    railroadId: RailroadId
    actions: GameAction[]
}

// A player's turn: their Decision and everything it set off.
export type HistoryTurn = {
    kind: 'turn'
    key: string
    playerId: string
    decision: Decision
    actions: GameAction[]
}

export type HistoryDividends = {
    kind: 'dividends'
    key: string
    round: number
    action: GameAction
}

// A game called by its players: the platform's action, standing alone.
export type HistoryCall = { kind: 'call'; key: string; action: GameAction }

export type HistoryEntry = HistoryAuction | HistoryTurn | HistoryDividends | HistoryCall

function turnDecision(action: GameAction): Decision | undefined {
    if (isCapitalize(action)) return Decision.Capitalization
    if (isDevelop(action)) return Decision.Development
    if (isExpand(action)) return Decision.Expansion
    return undefined
}

function auctionedRailroad(action: GameAction): RailroadId | undefined {
    if (isPlaceBid(action) || isPassBid(action)) return action.metadata?.railroadId
    if (isAwardShare(action)) return action.metadata?.sale.railroadId
    return undefined
}

// Groups actions oldest first: each opening auction by railroad, each turn under its player and
// Decision with everything it set off, and each General Dividends on its own, numbered.
export function historyEntries(actions: readonly GameAction[]): HistoryEntry[] {
    const entries: HistoryEntry[] = []
    let open: HistoryAuction | HistoryTurn | undefined
    let round = 0
    for (const action of actions) {
        if (isCallGameAction(action)) {
            entries.push({ kind: 'call', key: action.id, action })
            open = undefined
            continue
        }
        if (isPayGeneralDividends(action)) {
            round += 1
            entries.push({ kind: 'dividends', key: action.id, round, action })
            open = undefined
            continue
        }
        const decision = turnDecision(action)
        if (decision && action.playerId) {
            open = {
                kind: 'turn',
                key: action.id,
                playerId: action.playerId,
                decision,
                actions: [action]
            }
            entries.push(open)
            continue
        }
        if (open?.kind === 'turn') {
            open.actions.push(action)
            continue
        }
        const railroadId = auctionedRailroad(action)
        if (railroadId === undefined) {
            continue
        }
        if (open?.railroadId !== railroadId) {
            open = { kind: 'auction', key: action.id, railroadId, actions: [] }
            entries.push(open)
        }
        open.actions.push(action)
    }
    return entries
}

// Which General Dividends an action is, counted in the actions that led to it.
export function dividendRound(
    actions: readonly GameAction[],
    action: GameAction
): number | undefined {
    if (!isPayGeneralDividends(action)) {
        return undefined
    }
    const index = actions.filter(isPayGeneralDividends).findIndex((paid) => paid.id === action.id)
    return index < 0 ? undefined : index + 1
}

// The Chicago Dividend, the Wabash opening and General Dividends among the actions.
export function eventActions(actions: readonly GameAction[]): GameAction[] {
    return actions.filter(
        (action) =>
            isPayChicagoDividend(action) || isOpenWabash(action) || isPayGeneralDividends(action)
    )
}

export function entryActions(entry: HistoryEntry): GameAction[] {
    return entry.kind === 'dividends' || entry.kind === 'call' ? [entry.action] : entry.actions
}

// History View stops on player actions, so the state it shows is the last player action's, with
// the system actions it set off.
export function viewedStep(actions: readonly GameAction[]): GameAction[] {
    const shown = actions.findLastIndex((action) => action.source === ActionSource.User)
    return shown < 0 ? [] : actions.slice(shown)
}

// The waiting view's last step: the latest entry, so a turn in progress shows all of it.
export function lastStep(actions: readonly GameAction[]): GameAction[] {
    const latest = historyEntries(actions).at(-1)
    return latest ? entryActions(latest) : []
}
