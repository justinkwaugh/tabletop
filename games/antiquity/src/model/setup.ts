import { cornerTiles } from '../components/layouts.js'
import type { HydratedAntiquityGameState } from './gameState.js'
import { cityHexes, type HexId } from './hexes.js'
import { touchesCity } from './fieldwork.js'

export function startingTiles(state: HydratedAntiquityGameState): number[] {
    const { tiles, cities } = state.countryside
    const map = state.countryside.survey().map
    const taken = cities.map(({ center }) => map.hex(center).tile)
    return cornerTiles(tiles.map(({ center }) => center)).filter((tile) => !taken.includes(tile))
}

export function firstCityProblem(
    state: HydratedAntiquityGameState,
    center: HexId
): string | undefined {
    const land = state.countryside.survey()
    if (!land.has(center)) return 'That is not on the map'
    const { tile } = land.map.hex(center)
    if (!startingTiles(state).includes(tile)) return 'Choose a starting tile that is still free'
    const hexes = cityHexes(center)
    if (!hexes.every((hex) => land.has(hex) && land.map.hex(hex).tile === tile)) {
        return 'A first city lies wholly on its starting tile'
    }
    return touchesCity(land, hexes) ? 'A city cannot lie next to another city' : undefined
}

export function firstCitySites(state: HydratedAntiquityGameState): HexId[] {
    return [...state.countryside.survey().map.hexes.keys()].filter(
        (hex) => firstCityProblem(state, hex) === undefined
    )
}
