import type { RoadsAndBoatsProjectedState } from '@tabletop/roads-and-boats'

// As in an online game, where everybody plays at the same time.
export function playedTogether(state: RoadsAndBoatsProjectedState) {
    delete state.oneAtATime
    state.activePlayerIds = [...state.turnManager.turnOrder]
}
