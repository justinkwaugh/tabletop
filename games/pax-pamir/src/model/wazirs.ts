import * as Type from 'typebox'
import { Headline } from '../components/khyberKnives.js'
import { SpecialAction } from '../components/modes.js'
import { WAZIRS } from '../components/wazirs.js'
import { REGIONS, REGION_NAMES, Region } from '../components/regions.js'
import type { HydratedPaxGameState } from './gameState.js'
import { rulerOf } from './influence.js'

export const CONSOLIDATE_COST_PER_UNIT = 2
export const REGIME_CHANGE_COST = 6

export type Wazir = Type.Static<typeof Wazir>
export const Wazir = Type.Object({
    region: Type.Enum(Region),
    // The tableau card it has acted with this turn.
    hostId: Type.Optional(Type.Integer())
})

export function newWazirs(): Wazir[] {
    return REGIONS.map((region) => ({ region }))
}

export function wazirIn(state: HydratedPaxGameState, region: Region): Wazir | undefined {
    return state.wazirs?.find((wazir) => wazir.region === region)
}

// A Wazir goes with the rule of its region, and is nobody's while the region has no ruler.
export function wazirsOf(state: HydratedPaxGameState, playerId: string): Wazir[] {
    if (state.getPlayerState(playerId).loyalty === undefined) return []
    return (state.wazirs ?? []).filter(
        ({ region }) => rulerOf(state, region)?.playerId === playerId
    )
}

// Why a player cannot lend one of a Wazir's actions to a card.
export function wazirProblem(
    state: HydratedPaxGameState,
    playerId: string,
    region: Region,
    action: SpecialAction
): string | undefined {
    const wazir = wazirIn(state, region)
    if (!wazir) return 'There are no Wazirs in this game'
    if (!WAZIRS[region].actions.includes(action)) return 'That Wazir has no such action'
    if (region === Region.Punjab && state.headline(Headline.FamineInIndia)) {
        return 'The Wazir of Punjab does nothing during the famine'
    }
    if (wazir.hostId !== undefined) return 'That Wazir has already acted this turn'
    if (rulerOf(state, region)?.playerId !== playerId) {
        return `You do not rule ${REGION_NAMES[region]}`
    }
    return action === SpecialAction.RegimeChange && state.regime === WAZIRS[region].regime
        ? 'That is the regime already'
        : undefined
}
