import { assertExists } from '@tabletop/common'
import { HydratedTakGameState } from '../model/gameState.js'

export function turnHolder(state: HydratedTakGameState): string {
    const turn = state.turnManager.currentTurn()
    assertExists(turn, 'A piece is placed or a stack moved only during a turn')
    return turn.playerId
}
