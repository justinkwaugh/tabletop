import { describe, expect, it } from 'vitest'
import { DETROIT, HexKind, MAP_HEXES, type HexId } from '../components/map.js'
import { RailroadId, buildableCubes, railroadDefinition } from '../components/railroads.js'
import { INDUSTRIAL_CITY_TRACKS } from '../components/rules.js'
import { Table, holdings } from '../testing/table.js'
import { EndCondition, endConditions } from './endCheck.js'
import type { HydratedWabashGameState } from './gameState.js'

const FARMS: readonly HexId[] = MAP_HEXES.filter((hex) => hex.kind === HexKind.Farm).map(
    (hex) => hex.id
)
const CITIES: readonly HexId[] = MAP_HEXES.filter((hex) => hex.kind === HexKind.City).map(
    (hex) => hex.id
)

function board() {
    return new Table(4).hydrated
}

function buildTrack(state: HydratedWabashGameState, id: RailroadId, count: number) {
    state.railroad(id).track.push(...FARMS.slice(0, count))
}

function sellAllShares(state: HydratedWabashGameState, id: RailroadId) {
    state.railroad(id).shares = { dana: railroadDefinition(id).shares }
}

describe('the end of the game (General Dividends)', () => {
    it('is not due at the start', () => {
        expect(endConditions(board())).toEqual([])
    })

    it('comes when three railroads have built all their track (rulings: buildable cubes)', () => {
        const state = board()
        buildTrack(state, RailroadId.PA, buildableCubes(RailroadId.PA))
        buildTrack(state, RailroadId.BO, buildableCubes(RailroadId.BO))
        buildTrack(state, RailroadId.NYC, buildableCubes(RailroadId.NYC) - 1)
        expect(endConditions(state)).toEqual([])
        state.railroad(RailroadId.NYC).track.push(FARMS[buildableCubes(RailroadId.NYC) - 1])
        expect(endConditions(state)).toEqual([EndCondition.TrackBuilt])
    })

    it('comes when three railroads have sold all their shares, the Wabash counting (rulings: the Wabash counts as sold out)', () => {
        const state = board()
        sellAllShares(state, RailroadId.PA)
        sellAllShares(state, RailroadId.BO)
        state.railroad(RailroadId.Wabash).shares = holdings('dana')
        expect(endConditions(state)).toEqual([])
        sellAllShares(state, RailroadId.Wabash)
        expect(endConditions(state)).toEqual([EndCondition.SharesSold])
    })

    it('comes when three or fewer development cubes are left', () => {
        const state = board()
        state.developed.push(...CITIES.slice(0, 16))
        expect(endConditions(state)).toEqual([])
        state.developed.push(CITIES[16])
        expect(endConditions(state)).toEqual([EndCondition.DevelopmentCubes])
    })

    it('comes when Detroit is at 8', () => {
        const state = board()
        state.industry[DETROIT] = INDUSTRIAL_CITY_TRACKS[DETROIT].length - 2
        expect(endConditions(state)).toEqual([])
        state.industry[DETROIT] = INDUSTRIAL_CITY_TRACKS[DETROIT].length - 1
        expect(INDUSTRIAL_CITY_TRACKS[DETROIT][state.industry[DETROIT]]).toBe(8)
        expect(endConditions(state)).toEqual([EndCondition.DetroitDeveloped])
    })

    it('lists every condition met', () => {
        const state = board()
        for (const id of [RailroadId.PA, RailroadId.BO, RailroadId.Wabash]) {
            sellAllShares(state, id)
        }
        state.industry[DETROIT] = INDUSTRIAL_CITY_TRACKS[DETROIT].length - 1
        expect(endConditions(state)).toEqual([
            EndCondition.SharesSold,
            EndCondition.DetroitDeveloped
        ])
    })
})
