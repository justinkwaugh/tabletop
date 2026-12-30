import type { HydratedCannesGameState } from '@tabletop/cannes'

export function takeOf({ turnManager }: HydratedCannesGameState): number {
    return Object.values(turnManager.turnCounts).reduce((sum, turns) => sum + turns, 1)
}
