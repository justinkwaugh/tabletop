import { isCallGameAction, type CallGameAction, type GameAction } from '@tabletop/common'
import {
    isDealHand,
    isJoker,
    isEndHand,
    isPlayCard,
    isSettleSlate,
    type Contract,
    type Declaration,
    type HandResult,
    type RowSettlement,
    type SlateCell,
    type SlateResult
} from '@tabletop/coiffeur-jass'
import { actionLine, type Names } from './actionDescription.js'
import { rowTallyOf, scoreSheet, type ScoreSheet } from './scoreSheet.js'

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
export type HandEnd = {
    hand: number | undefined
    result: HandResult
    // The score sheet as this hand left it, when the history on hand reaches back to the start.
    sheet?: ScoreSheet
    // The tied rows settled after it, when it was the game's last hand.
    settled?: SlateResult
}

type SheetPlayer = { playerId: string; slate: SlateCell[]; sticks: number; potatoes: number }

// Each hand's end by the id of the action that ended it. The first hand has no deal action, so it
// is numbered, and the score sheet rebuilt, only when the history is complete.
export function handEnds(
    actions: readonly GameAction[],
    completeHistory: boolean,
    contracts: readonly Contract[],
    playerIds: readonly string[]
): Map<string, HandEnd> {
    let hand = completeHistory ? 1 : undefined
    const players: SheetPlayer[] = playerIds.map((playerId) => ({
        playerId,
        slate: [],
        sticks: 0,
        potatoes: 0
    }))
    const settled: RowSettlement[] = []
    const pay = (row: RowSettlement) => {
        settled.push(row)
        for (const player of players) {
            const tally = rowTallyOf(row, player.playerId)
            player.sticks += tally.sticks
            player.potatoes += tally.potatoes
        }
    }
    const sheet = () =>
        completeHistory
            ? scoreSheet(
                  contracts,
                  players.map((player) => ({ ...player, slate: [...player.slate] })),
                  [...settled]
              )
            : undefined
    const ends = new Map<string, HandEnd>()
    let last: HandEnd | undefined
    for (const action of actions) {
        if (isDealHand(action)) {
            hand = action.metadata?.deal
        } else if (isEndHand(action) && action.metadata) {
            const result = action.metadata
            players
                .find((player) => player.playerId === result.declarerId)
                ?.slate.push({ contract: result.contract, written: result.written })
            for (const score of result.players) {
                const player = players.find((each) => each.playerId === score.playerId)
                if (player) {
                    player.sticks += score.sticks
                    player.potatoes += score.potatoes
                }
            }
            if (result.row) {
                pay(result.row)
            }
            last = { hand, result, ...withSheet(sheet()) }
            ends.set(action.id, last)
        } else if (isSettleSlate(action) && action.metadata && last) {
            action.metadata.rows.forEach(pay)
            Object.assign(last, { settled: action.metadata }, withSheet(sheet()))
        }
    }
    return ends
}

// How each Joker on the score sheet was played, by player and contract, from the hands' ends.
export function jokerPlays(actions: readonly GameAction[]): Map<string, Declaration> {
    const plays = new Map<string, Declaration>()
    for (const action of actions) {
        if (isEndHand(action) && action.metadata && isJoker(action.metadata.contract)) {
            const { declarerId, contract, declaration } = action.metadata
            plays.set(jokerKey(declarerId, contract), declaration)
        }
    }
    return plays
}

export function jokerKey(playerId: string, contract: Contract): string {
    return `${playerId}:${contract}`
}

function withSheet(sheet: ScoreSheet | undefined): { sheet?: ScoreSheet } {
    return sheet === undefined ? {} : { sheet }
}
