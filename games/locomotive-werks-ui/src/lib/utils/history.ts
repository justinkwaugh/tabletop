import type { GameAction, Phase, Round } from '@tabletop/common'
import {
    PassOverReason,
    PhaseName,
    isAdjustMarket,
    isDevelop,
    isExpandCapacity,
    isPassDevelopment,
    isPayTaxes,
    isShip,
    type AdjustMarket,
    type FlowNotes,
    type PassOver,
    type PayTaxes,
    type SellingEnd
} from '@tabletop/locomotive-werks'

// One thing a player's turn holds: an action they took, or a turn the engine passed over for them,
// which the action that passed it over records.
export type TurnItem =
    { kind: 'action'; action: GameAction } | { kind: 'passOver'; passOver: PassOver }

// The last action an entry shows, where pressing it jumps the board.
type Jump = { jumpIndex: number | undefined }

export type HistoryTurn = Jump & {
    kind: 'turn'
    key: string
    playerId: string
    phase: string
    items: TurnItem[]
}

// Selling has ended, and why when the record says.
export type HistorySellingEnds = Jump & {
    kind: 'sellingEnds'
    key: string
    reason?: SellingEnd
}

// A round's Taxes and Market Demands as one entry; a game that ends at its taxes has no Market
// Demands.
export type HistoryRoundEnd = Jump & {
    kind: 'roundEnd'
    key: string
    round: number
    taxes: PayTaxes
    market?: AdjustMarket
}

export type HistoryEntry = HistoryTurn | HistorySellingEnds | HistoryRoundEnd

export type HistoryRound = {
    key: string
    number: number
    // The last action before the next round, where a jump shows the round as it ended.
    lastIndex?: number
    entries: HistoryEntry[]
}

// The turns an action passed over and how selling ended, where the action records them.
function flowNotes(action: GameAction): FlowNotes {
    if (
        isDevelop(action) ||
        isPassDevelopment(action) ||
        isExpandCapacity(action) ||
        isShip(action) ||
        isAdjustMarket(action)
    ) {
        return action.metadata ?? {}
    }
    return {}
}

// A phase's end is the index after its last action.
function phaseAt(phases: readonly Phase[], index: number): string {
    return (
        phases.find(
            (phase) => phase.start <= index && (phase.end === undefined || index < phase.end)
        )?.name ?? ''
    )
}

// Under Buy and Ship one turn buys and then sells: its buying (a purchase, or buying passed over)
// and its selling (a sale, or nothing to sell) share one entry.
function buys(item: TurnItem | undefined): boolean {
    if (item?.kind === 'action') {
        return isExpandCapacity(item.action)
    }
    return (
        item?.passOver.reason === PassOverReason.CantAfford ||
        item?.passOver.reason === PassOverReason.NoWerk
    )
}

function sells(item: TurnItem): boolean {
    return item.kind === 'action'
        ? isShip(item.action)
        : item.passOver.reason === PassOverReason.NothingToSell
}

// Groups the actions oldest first into rounds of entries: one entry per player turn, the turns the
// engine passed over among them where their action records them, a line where selling ends, and
// the round's Taxes and Market Demands as one entry.
export function historyRounds(
    actions: readonly GameAction[],
    rounds: readonly Round[],
    phases: readonly Phase[]
): HistoryRound[] {
    const groups: HistoryRound[] = []
    let nextRound = 0
    let open: HistoryTurn | undefined
    let sellingEnded = false

    const current = (): HistoryRound => {
        if (groups.length === 0) {
            groups.push({ key: 'round-0', number: 0, entries: [] })
        }
        return groups[groups.length - 1]
    }
    const openRoundsFrom = (index: number) => {
        while (nextRound < rounds.length && rounds[nextRound].start <= index) {
            const round = rounds[nextRound]
            groups.push({
                key: `round-${round.number}`,
                number: round.number,
                lastIndex: round.end === undefined ? undefined : round.end - 1,
                entries: []
            })
            open = undefined
            sellingEnded = false
            nextRound += 1
        }
    }
    const addToTurn = (
        playerId: string,
        phase: string,
        item: TurnItem,
        key: string,
        index: number | undefined
    ) => {
        if (
            open?.playerId === playerId &&
            open.phase === phase &&
            phase === PhaseName.CapacityAndFirstShipment &&
            buys(open.items.at(-1)) &&
            sells(item)
        ) {
            open.items.push(item)
            open.jumpIndex = index
            return
        }
        open = { kind: 'turn', key, playerId, phase, items: [item], jumpIndex: index }
        current().entries.push(open)
    }
    const endSelling = (key: string, index: number | undefined, reason?: SellingEnd) => {
        current().entries.push({ kind: 'sellingEnds', key, reason, jumpIndex: index })
        sellingEnded = true
        open = undefined
    }

    for (const action of actions) {
        const index = action.index ?? 0
        openRoundsFrom(index)
        if (isPayTaxes(action)) {
            if (!sellingEnded) {
                endSelling(`${action.id}-ends`, index)
            }
            current().entries.push({
                kind: 'roundEnd',
                key: action.id,
                round: current().number,
                taxes: action,
                jumpIndex: index
            })
            open = undefined
        } else if (isAdjustMarket(action)) {
            const end = current().entries.at(-1)
            if (end?.kind === 'roundEnd') {
                end.market = action
                end.jumpIndex = index
            }
        } else if (action.playerId) {
            addToTurn(
                action.playerId,
                phaseAt(phases, index),
                { kind: 'action', action },
                action.id,
                index
            )
        }
        // What the action set off comes after it, in the round the next action begins.
        const { passedOver = [], sellingEnds } = flowNotes(action)
        if (passedOver.length > 0 || sellingEnds) {
            openRoundsFrom(index + 1)
        }
        passedOver.forEach((passOver, place) =>
            addToTurn(
                passOver.playerId,
                passOver.phase,
                { kind: 'passOver', passOver },
                `${action.id}-passed-${place}`,
                index
            )
        )
        if (sellingEnds) {
            endSelling(`${action.id}-ends`, index, sellingEnds)
        }
    }
    openRoundsFrom(Infinity)
    return groups
}
