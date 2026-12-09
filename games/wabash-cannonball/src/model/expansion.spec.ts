import { describe, expect, it } from 'vitest'
import {
    BALTIMORE,
    CHICAGO,
    FORT_WAYNE,
    HexKind,
    MAP_HEXES,
    NEW_YORK,
    PHILADELPHIA,
    PITTSBURGH,
    type HexId
} from '../components/map.js'
import { MAX_TRACK_PER_EXPANSION, RailroadId } from '../components/railroads.js'
import { Table } from '../testing/table.js'
import { buildChoices, buildCost, canBuild, canEnter, canExpand } from './expansion.js'
import { cubesLeft } from './network.js'

const HARRISBURG = 'harrisburg'
const PA_TO_HARRISBURG: readonly HexId[] = [PHILADELPHIA, 'c16r05', 'c15r05', 'c14r05', HARRISBURG]
const MINE_BY_HARRISBURG = 'c13r04'
const FARMS_BY_NEW_YORK = ['c18r02', 'c18r04']
const TIMBER_BY_NEW_YORK = ['c17r02', 'c17r03']
const FARM_BY_PHILADELPHIA_AND_BALTIMORE = 'c16r06'

function board() {
    return new Table(4).hydrated
}

describe('the cost of a track (Expansion)', () => {
    it('is a city’s printed cost times one more than the railroads there, up to all five', () => {
        const state = board()
        const others = [RailroadId.BO, RailroadId.NYC, RailroadId.CO, RailroadId.Wabash]
        expect(buildCost(state, RailroadId.PA, HARRISBURG)).toBe(2)
        others.forEach((id, index) => {
            state.railroad(id).track.push(HARRISBURG)
            expect(buildCost(state, RailroadId.PA, HARRISBURG)).toBe(2 * (index + 2))
        })
        state.railroad(RailroadId.PA).track = [...PA_TO_HARRISBURG.slice(0, -1)]
        state.railroad(RailroadId.PA).treasury = 10
        expect(canBuild(state, RailroadId.PA, HARRISBURG, 0)).toBe(true)
    })

    it('multiplies a farm’s and an industrial city’s printed cost the same way', () => {
        const state = board()
        expect(buildCost(state, RailroadId.PA, FARM_BY_PHILADELPHIA_AND_BALTIMORE)).toBe(1)
        state.railroad(RailroadId.BO).track.push(FARM_BY_PHILADELPHIA_AND_BALTIMORE)
        expect(buildCost(state, RailroadId.PA, FARM_BY_PHILADELPHIA_AND_BALTIMORE)).toBe(2)
        expect(buildCost(state, RailroadId.PA, PITTSBURGH)).toBe(4)
        state.railroad(RailroadId.NYC).track.push(PITTSBURGH)
        expect(buildCost(state, RailroadId.PA, PITTSBURGH)).toBe(8)
    })

    it('multiplies Chicago’s printed 3 like a city’s (rulings: Chicago is a shared city)', () => {
        const state = board()
        expect(buildCost(state, RailroadId.NYC, CHICAGO)).toBe(3)
        state.railroad(RailroadId.PA).track.push(CHICAGO)
        expect(buildCost(state, RailroadId.NYC, CHICAGO)).toBe(6)
        state.railroad(RailroadId.BO).track.push(CHICAGO)
        expect(buildCost(state, RailroadId.NYC, CHICAGO)).toBe(9)
    })

    it('is a timber’s or a mine’s printed cost', () => {
        const state = board()
        expect(buildCost(state, RailroadId.NYC, TIMBER_BY_NEW_YORK[1])).toBe(2)
        expect(buildCost(state, RailroadId.PA, MINE_BY_HARRISBURG)).toBe(3)
    })
})

describe('where a railroad may build (Expansion)', () => {
    it('only next to its own track, its start city included (rulings: connection)', () => {
        const state = board()
        state.railroad(RailroadId.PA).track = [...PA_TO_HARRISBURG]
        expect(canEnter(state, RailroadId.NYC, FARMS_BY_NEW_YORK[1])).toBe(true)
        expect(canEnter(state, RailroadId.NYC, 'c18r05')).toBe(false)
        expect(canEnter(state, RailroadId.PA, MINE_BY_HARRISBURG)).toBe(true)
        expect(canEnter(state, RailroadId.NYC, MINE_BY_HARRISBURG)).toBe(false)
    })

    it('never into a hex it is already in', () => {
        const state = board()
        state.railroad(RailroadId.NYC).track = [NEW_YORK, FARMS_BY_NEW_YORK[1]]
        expect(canEnter(state, RailroadId.NYC, NEW_YORK)).toBe(false)
        expect(canEnter(state, RailroadId.NYC, FARMS_BY_NEW_YORK[1])).toBe(false)
        expect(canEnter(state, RailroadId.NYC, 'c18r05')).toBe(true)
    })

    it('never into another railroad’s start city', () => {
        const state = board()
        state.railroad(RailroadId.NYC).track = [NEW_YORK, 'c18r04', 'c18r05']
        expect(canEnter(state, RailroadId.NYC, PHILADELPHIA)).toBe(false)
        expect(canEnter(state, RailroadId.NYC, 'c17r04')).toBe(true)
        state.railroad(RailroadId.PA).track.push(FARM_BY_PHILADELPHIA_AND_BALTIMORE)
        expect(canEnter(state, RailroadId.PA, BALTIMORE)).toBe(false)
    })

    it('never into a timber or a mine another railroad is in', () => {
        const state = board()
        state.railroad(RailroadId.PA).track.push(TIMBER_BY_NEW_YORK[1])
        expect(canEnter(state, RailroadId.NYC, TIMBER_BY_NEW_YORK[1])).toBe(false)
        expect(canEnter(state, RailroadId.NYC, TIMBER_BY_NEW_YORK[0])).toBe(true)
        state.railroad(RailroadId.PA).track = [...PA_TO_HARRISBURG]
        state.railroad(RailroadId.BO).track.push(MINE_BY_HARRISBURG)
        expect(canEnter(state, RailroadId.PA, MINE_BY_HARRISBURG)).toBe(false)
    })

    it('into a farm, city, industrial city or Chicago another railroad is in', () => {
        const state = board()
        state.railroad(RailroadId.PA).track.push(FARMS_BY_NEW_YORK[1])
        expect(canEnter(state, RailroadId.NYC, FARMS_BY_NEW_YORK[1])).toBe(true)
        state.railroad(RailroadId.PA).track = [...PA_TO_HARRISBURG]
        state.railroad(RailroadId.BO).track.push(HARRISBURG)
        expect(canEnter(state, RailroadId.CO, HARRISBURG)).toBe(false)
        state.railroad(RailroadId.CO).track.push('c14r03')
        expect(canEnter(state, RailroadId.CO, HARRISBURG)).toBe(true)
        state.railroad(RailroadId.NYC).track.push('c11r04', 'c00r03')
        state.railroad(RailroadId.BO).track.push(PITTSBURGH, CHICAGO)
        expect(canEnter(state, RailroadId.NYC, PITTSBURGH)).toBe(true)
        expect(canEnter(state, RailroadId.NYC, CHICAGO)).toBe(true)
    })

    it('never off the board', () => {
        expect(canEnter(board(), RailroadId.NYC, 'atlantis')).toBe(false)
    })
})

describe('building a track (Expansion)', () => {
    it('builds up to three tracks in one Expansion', () => {
        const state = board()
        state.railroad(RailroadId.NYC).treasury = 10
        for (let built = 0; built < MAX_TRACK_PER_EXPANSION; built++) {
            expect(canBuild(state, RailroadId.NYC, FARMS_BY_NEW_YORK[0], built)).toBe(true)
        }
        expect(canBuild(state, RailroadId.NYC, FARMS_BY_NEW_YORK[0], MAX_TRACK_PER_EXPANSION)).toBe(
            false
        )
        expect(buildChoices(state, RailroadId.NYC, MAX_TRACK_PER_EXPANSION)).toEqual([])
    })

    it('pays from the railroad’s treasury, so builds only what it can afford', () => {
        const state = board()
        expect(buildChoices(state, RailroadId.NYC, 0)).toEqual([])
        state.railroad(RailroadId.NYC).treasury = 1
        expect(canBuild(state, RailroadId.NYC, FARMS_BY_NEW_YORK[0], 0)).toBe(true)
        expect(canBuild(state, RailroadId.NYC, TIMBER_BY_NEW_YORK[0], 0)).toBe(false)
        expect([...buildChoices(state, RailroadId.NYC, 0)].sort()).toEqual(FARMS_BY_NEW_YORK)
        state.railroad(RailroadId.NYC).treasury = 2
        expect([...buildChoices(state, RailroadId.NYC, 0)].sort()).toEqual(
            [...FARMS_BY_NEW_YORK, ...TIMBER_BY_NEW_YORK].sort()
        )
    })

    it('needs a buildable cube left (rulings: buildable cubes)', () => {
        const state = board()
        const nyc = state.railroad(RailroadId.NYC)
        nyc.treasury = 10
        expect(cubesLeft(nyc)).toBe(23)
        const elsewhere = MAP_HEXES.filter(
            (hex) => hex.kind === HexKind.Farm && !FARMS_BY_NEW_YORK.includes(hex.id)
        ).map((hex) => hex.id)
        nyc.track.push(...elsewhere.slice(0, 22))
        expect(cubesLeft(nyc)).toBe(1)
        expect(canBuild(state, RailroadId.NYC, FARMS_BY_NEW_YORK[0], 0)).toBe(true)
        nyc.track.push(elsewhere[22])
        expect(cubesLeft(nyc)).toBe(0)
        expect(canBuild(state, RailroadId.NYC, FARMS_BY_NEW_YORK[0], 0)).toBe(false)
    })

    it('gives the closed Wabash nowhere to build until it has its Fort Wayne cube', () => {
        const state = board()
        const wabash = state.railroad(RailroadId.Wabash)
        wabash.treasury = 10
        expect(cubesLeft(wabash)).toBe(10)
        expect(canExpand(state, RailroadId.Wabash)).toBe(false)
        wabash.track.push(FORT_WAYNE)
        expect(cubesLeft(wabash)).toBe(10)
        expect(canExpand(state, RailroadId.Wabash)).toBe(true)
    })
})
