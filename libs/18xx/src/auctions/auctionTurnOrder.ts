import { assert } from '@tabletop/common'

/** The players after this one in turn order, wrapping round to end with the player themself. */
export function playersFollowing(order: readonly string[], playerId: string): string[] {
    const index = order.indexOf(playerId)
    assert(index >= 0, 'The player is in the turn order')
    return order.map((_, offset) => order[(index + 1 + offset) % order.length])
}
