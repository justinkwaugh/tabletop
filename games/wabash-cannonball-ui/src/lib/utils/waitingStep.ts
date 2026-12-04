import type { GameAction } from '@tabletop/common'
import { isExpand, isPassBid, isPlaceBid } from '@tabletop/wabash-cannonball'
import type { Description } from './describeAction.js'

// The last step as the waiting view lists it: every action, but each run of bids and passes
// summed up as one line, each bidder once with where they ended ("Rhys $3 · Dana passed").
export type WaitingItem =
    { kind: 'action'; action: GameAction } | { kind: 'bids'; key: string; description: Description }

function bidsLine(bids: readonly GameAction[]): Description {
    const last = new Map<string, string>()
    for (const action of bids) {
        if (!action.playerId) continue
        if (isPlaceBid(action)) last.set(action.playerId, `$${action.amount}`)
        else last.set(action.playerId, 'passed')
    }
    // Each bidder in the order they first bid, so the line reads round the table.
    const order = [...new Set(bids.flatMap((action) => (action.playerId ? [action.playerId] : [])))]
    return [
        'Bids ',
        ...order.flatMap((playerId, index): Description => [
            ...(index === 0 ? [] : [' · ']),
            { playerId },
            ` ${last.get(playerId)}`
        ])
    ]
}

export function waitingItems(step: readonly GameAction[]): WaitingItem[] {
    const items: WaitingItem[] = []
    let run: GameAction[] = []
    const flush = () => {
        if (run.length === 0) return
        items.push({ kind: 'bids', key: run[0].id, description: bidsLine(run) })
        run = []
    }
    for (const action of step) {
        if (isPlaceBid(action) || isPassBid(action)) {
            run.push(action)
            continue
        }
        flush()
        items.push({ kind: 'action', action })
    }
    flush()
    return items
}

// Whether the step is an Expansion, which the waiting view writes as the history does: the
// railroad, each space with its cost and the total.
export function isExpansionStep(step: readonly GameAction[]): boolean {
    return step.some(isExpand)
}
