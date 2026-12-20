import type { GameAction, OffsetCoordinates } from '@tabletop/common'
import { spaceKey, type HydratedTakGameState } from '@tabletop/tak'
import { isTakMove, moveSpacesOf } from './moveSpaces.js'

// Where "Tak!" stands over the board after the move that brought it: the last space the move left
// a piece on that is on a road the mover now threatens, or else the last space it left one on.
export function takSpaceOf(
    state: HydratedTakGameState,
    action: GameAction
): OffsetCoordinates | undefined {
    if (!isTakMove(action)) return undefined
    const spaces = moveSpacesOf(action).landed
    const size = state.board.size
    const onRoad = new Set<number>()
    for (const road of state.threatenedRoads(state.colorOf(action.playerId))) {
        for (const coords of road) onRoad.add(spaceKey(size, coords))
    }
    return spaces.findLast((coords) => onRoad.has(spaceKey(size, coords))) ?? spaces.at(-1)
}
