import type { GameAction } from '@tabletop/common'
import { isUsePower } from '@tabletop/zarcana'
import type { CoinFace } from '@tabletop/card-territory-ui'
import { powerCoin } from '$lib/board/cardFaces.js'

// The coin of the power a use took, as the action panel showed it.
export function actionCoins(action: GameAction): CoinFace[] {
    if (!isUsePower(action)) return []
    const face = action.metadata ? powerCoin(action.metadata.power) : undefined
    return face ? [face] : []
}
