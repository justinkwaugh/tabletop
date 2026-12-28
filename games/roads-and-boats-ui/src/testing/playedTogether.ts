import type { RoadsAndBoatsProjectedState } from '@tabletop/roads-and-boats'

export function playedTogether(state: RoadsAndBoatsProjectedState) {
    delete state.oneAtATime
    state.activePlayerIds = [...state.turnManager.turnOrder]
}
