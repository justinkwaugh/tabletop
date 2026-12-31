import type { Visibility } from '@tabletop/common'
import type { ViraGameState } from './gameState.js'
import { ShownHandPolicy } from './playerState.js'

// Everyone sees the declarer's hand once it is laid face up.
function isShownHand(context: Visibility.PolicyContext<ViraGameState>): boolean {
    const { root, parent } = context
    return (
        typeof parent === 'object' &&
        parent !== null &&
        'playerId' in parent &&
        root.shownHandId !== undefined &&
        parent.playerId === root.shownHandId
    )
}

export const ViraVisibilityPolicies = {
    [ShownHandPolicy]: isShownHand
}
