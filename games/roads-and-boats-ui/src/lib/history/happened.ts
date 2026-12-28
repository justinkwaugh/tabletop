import { RecordedHistory, type GameAction } from '@tabletop/common'
import {
    HydratedRoadsAndBoatsGameState,
    type RoadsAndBoatsProjectedState
} from '@tabletop/roads-and-boats'

export type Happened = {
    readonly action: GameAction
    readonly before: HydratedRoadsAndBoatsGameState
    readonly after: HydratedRoadsAndBoatsGameState
}

// Recorded actions, each with the state before and after it, as far back as the record goes.
export function happenedIn(
    state: RoadsAndBoatsProjectedState,
    actions: readonly GameAction[],
    actionIds: readonly string[]
): Happened[] {
    const first = state.actionCount - actions.length
    const wanted = actions.flatMap((action, index) =>
        actionIds.includes(action.id) ? [{ action, count: first + index }] : []
    )
    const [earliest] = wanted
    if (!earliest) return []
    const counts = new Set(wanted.flatMap(({ count }) => [count, count + 1]))
    // What came before the first of them need not be taken back.
    const since = actions.slice(earliest.count - first)
    const record = new RecordedHistory(state, since).select((past) =>
        counts.has(past.actionCount) ? past : undefined
    )
    const states = new Map<number, HydratedRoadsAndBoatsGameState>()
    for (const { before, after } of record.values()) {
        for (const past of [before, after]) {
            if (!past || states.has(past.actionCount)) continue
            states.set(past.actionCount, new HydratedRoadsAndBoatsGameState(past))
        }
    }
    return wanted.flatMap(({ action, count }) => {
        const [before, after] = [states.get(count), states.get(count + 1)]
        return before && after ? [{ action, before, after }] : []
    })
}
