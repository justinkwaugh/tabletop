import { ActionType } from '../definition/actions.js'
import type { HydratedHomeworldsGameState } from '../model/gameState.js'
import { Power } from '../model/powers.js'

export const POWER_ACTION_TYPES = [
    ActionType.Build,
    ActionType.Move,
    ActionType.Discover,
    ActionType.Capture,
    ActionType.Trade
] as const

const POWER_ACTION: Record<Power, ActionType> = {
    [Power.Build]: ActionType.Build,
    [Power.Move]: ActionType.Move,
    [Power.Discover]: ActionType.Discover,
    [Power.Capture]: ActionType.Capture,
    [Power.Trade]: ActionType.Trade
}

// The power actions the player can take now, each once.
export function openPowerActionTypes(
    state: HydratedHomeworldsGameState,
    playerId: string
): ActionType[] {
    const open = new Set<ActionType>()
    for (const use of state.powerUses(playerId)) {
        open.add(POWER_ACTION[use.power])
        if (open.size === POWER_ACTION_TYPES.length) break
    }
    return POWER_ACTION_TYPES.filter((type) => open.has(type))
}

// A catastrophe while a system is overpopulated, and ending the turn, open to the player always.
export function closingActionTypes(state: HydratedHomeworldsGameState): ActionType[] {
    return [...(state.hasCatastrophe() ? [ActionType.Catastrophe] : []), ActionType.EndTurn]
}
