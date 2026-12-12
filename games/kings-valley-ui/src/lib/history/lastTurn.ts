import { assertExists, type GameAction } from '@tabletop/common'
import { isMovePiece, isPushPillar, type Cell } from '@tabletop/kings-valley'

export type LastTurn = { from?: Cell; to?: Cell }

// The cells the latest move on screen touched, read from the actions that led to the state shown.
export function lastTurn(actions: readonly GameAction[]): LastTurn {
    for (let index = actions.length - 1; index >= 0; index--) {
        const action = actions[index]
        if (isMovePiece(action) || isPushPillar(action)) {
            assertExists(action.metadata, 'A processed move records where it came from')
            return { from: action.metadata.from, to: action.to }
        }
    }
    return {}
}
