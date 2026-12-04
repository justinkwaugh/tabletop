import type { GameAction, OffsetCoordinates } from '@tabletop/common'
import {
    isMoveStack,
    isPlacePiece,
    spaceKey,
    stepFrom,
    type HydratedTakGameState
} from '@tabletop/tak'

// Where "Tak!" stands over the board after the move that brought it: the last space the move left
// a piece on that is on a road the mover now threatens, or else the last space it left one on.
export function takSpaceOf(
    state: HydratedTakGameState,
    action: GameAction
): OffsetCoordinates | undefined {
    let spaces: OffsetCoordinates[]
    if (isPlacePiece(action)) spaces = [action.coords]
    else if (isMoveStack(action)) {
        spaces = action.drops.map((_, index) => stepFrom(action.from, action.direction, index + 1))
    } else return undefined
    const size = state.board.size
    const onRoad = new Set<number>()
    for (const road of state.threatenedRoads(state.colorOf(action.playerId))) {
        for (const coords of road) onRoad.add(spaceKey(size, coords))
    }
    return spaces.findLast((coords) => onRoad.has(spaceKey(size, coords))) ?? spaces.at(-1)
}
