import * as Type from 'typebox'
import { RailId } from '../model/land.js'
import { Tile } from '../model/tiles.js'
import { FIVE_PLAYER_MAPS } from './fivePlayer.js'
import { FOUR_PLAYER_MAPS } from './fourPlayer.js'
import { ONE_PLAYER_MAPS } from './onePlayer.js'
import { homeSitesOf, tilesOf, type HomeSites, type Scenario } from './scenario.js'
import { SIX_PLAYER_MAPS } from './sixPlayer.js'
import { THREE_PLAYER_MAPS } from './threePlayer.js'
import { TWO_PLAYER_MAPS } from './twoPlayer.js'

export const SCENARIOS: readonly Scenario[] = [
    ...ONE_PLAYER_MAPS,
    ...TWO_PLAYER_MAPS,
    ...THREE_PLAYER_MAPS,
    ...FOUR_PLAYER_MAPS,
    ...FIVE_PLAYER_MAPS,
    ...SIX_PLAYER_MAPS
]

export function findScenario(id: string): Scenario | undefined {
    return SCENARIOS.find((scenario) => scenario.id === id)
}

export function scenariosFor(playerCount: number): Scenario[] {
    return SCENARIOS.filter(({ players }) => players === playerCount)
}

export type MapLayout = Type.Static<typeof MapLayout>
export const MapLayout = Type.Object({ tiles: Type.Array(Tile), rails: Type.Array(RailId) })

const layouts = new Map<string, MapLayout>()

export function layoutOf(scenario: Scenario): MapLayout {
    const known = layouts.get(scenario.id)
    if (known) return known
    const layout = { tiles: tilesOf(scenario), rails: [...(scenario.rails ?? [])] }
    layouts.set(scenario.id, layout)
    return layout
}

const homes = new Map<string, HomeSites>()

export function homesOn(scenario: Scenario, playerCount: number): HomeSites {
    const key = `${scenario.id}/${playerCount}`
    const known = homes.get(key)
    if (known) return known
    const sites = homeSitesOf(scenario, layoutOf(scenario).tiles, playerCount)
    homes.set(key, sites)
    return sites
}
