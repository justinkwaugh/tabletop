import { HydratedFeudumGameState } from '@tabletop/feudum'

/** The State is left as it is. */
export function changedCopy(
    state: HydratedFeudumGameState,
    change: (copy: HydratedFeudumGameState) => void
): HydratedFeudumGameState {
    const copy = new HydratedFeudumGameState(state.dehydrate())
    change(copy)
    return copy
}
