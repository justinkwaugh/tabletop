import type { GameAction } from '@tabletop/common'
import { ChooseBoard } from '../actions/chooseBoard.js'
import type { OathProjectedState } from '../model/gameState.js'
import { buildAction } from './actions.js'

/** R-1.9 — the plainest board choice: the first board still in the box. */
export function firstFreeBoard(state: OathProjectedState, playerId: string): GameAction {
    const board = state.boardChoice?.free[0]
    if (!board) throw Error('R-1.9 — no board is being chosen')
    return buildAction(ChooseBoard, { playerId, color: board.color })
}
