import { PrairieRuntime } from '../definition/runtime.js'
import { FIXTURE_MAP } from '../maps/fixture/data.js'
import { PrairieMap } from '../maps/prairieMap.js'
import type { RailroadId } from '../maps/types.js'
import type { HydratedPrairieGameState } from '../model/gameState.js'
import type { BuiltLink, BuiltWesternBuild } from '../model/railroadState.js'
import { startState } from './game.js'

export const fixtureMap = new PrairieMap(FIXTURE_MAP)

export function hydratedState(count = 4): HydratedPrairieGameState {
    return PrairieRuntime.hydrator.hydrateState(startState(count))
}

export function built(railroadId: RailroadId, ...linkIds: string[]): BuiltLink[] {
    return linkIds.map((linkId) => ({ linkId, railroadId }))
}

export function trackState(track: BuiltLink[], westernBuilds: BuiltWesternBuild[] = []) {
    return { map: fixtureMap, track, westernBuilds }
}

export function fundRailroad(
    state: HydratedPrairieGameState,
    railroadId: RailroadId,
    { owners, treasury, links = [] }: { owners: string[]; treasury: number; links?: string[] }
) {
    const railroad = state.railroad(railroadId)
    railroad.owners.push(...owners)
    railroad.treasury = treasury
    state.track.push(...built(railroadId, ...links))
}
