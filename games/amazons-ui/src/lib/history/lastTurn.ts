import { assertExists, type GameAction } from '@tabletop/common'
import { isMoveAmazon, isShootArrow, type Square } from '@tabletop/amazons'

export type LastTurn = { from?: Square; to?: Square; arrow?: Square }

// The squares the latest turn on screen touched: where its amazon left and landed, and where its
// arrow struck, read from the actions that led to the state shown.
export function lastTurn(actions: readonly GameAction[]): LastTurn {
    const turn: LastTurn = {}
    for (let index = actions.length - 1; index >= 0; index--) {
        const action = actions[index]
        if (isShootArrow(action)) {
            if (turn.arrow !== undefined || turn.to !== undefined) break
            turn.arrow = action.to
        } else if (isMoveAmazon(action)) {
            assertExists(action.metadata, 'A processed move records where the amazon left')
            turn.to = action.to
            turn.from = action.metadata.from
            break
        }
    }
    return turn
}
