import { describe, expect, it } from 'vitest'
import { isRevealCities } from '../actions/rounds.js'
import { BuildingType } from '../components/buildings.js'
import { Good } from '../components/goods.js'
import { Saint } from '../components/saints.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { goods, put } from '../testing/position.js'
import { Table } from '../testing/table.js'
import { mannedHouses, settled } from '../testing/setup.js'
import { carriedGraves, choiceProblem, costOf } from './building.js'
import type { QuarterTurn } from './estate.js'
import type { HydratedAntiquityPlayerState } from './playerState.js'

function building(change: (ann: HydratedAntiquityPlayerState) => void = () => {}): Table {
    const table = settled(2)
    table.edit((state) => {
        const ann = state.getPlayerState('ann')
        mannedHouses(ann, 8)
        change(ann)
    })
    expect(table.state.machineState).toBe(MachineState.BuildingCities)
    return table
}

const cityId = 'city-2'
const at = (x: number, y: number, turn: QuarterTurn = 0) => ({ cityId, x, y, turn })

describe('city building', () => {
    it('lets one man at the University work every sound faculty beside it', () => {
        const { estate } = building((ann) => {
            put(ann.estate, BuildingType.University, 3, 2, { manned: true })
            put(ann.estate, BuildingType.Philosophy, 0, 1)
            put(ann.estate, BuildingType.Alchemy, 3, 4)
            put(ann.estate, BuildingType.Hospital, 5, 1, { turn: 1 })
        }).player('ann')
        expect(estate.works(BuildingType.Philosophy)).toBe(true)
        expect(estate.works(BuildingType.Alchemy)).toBe(true)
        expect(estate.works(BuildingType.Hospital)).toBe(false)
        estate.graves.push({ cityId, x: 2, y: 2 })
        expect(estate.works(BuildingType.Philosophy)).toBe(false)
        expect(estate.works(BuildingType.Alchemy)).toBe(true)
        estate.graves.push({ cityId, x: 3, y: 2 })
        expect(estate.works(BuildingType.Alchemy)).toBe(false)
    })

    it('lets the Faculty of Philosophy ignore different goods', () => {
        const { cities } = building((ann) => {
            put(ann.estate, BuildingType.Philosophy, 0, 1, { manned: true })
        }).player('ann')
        expect(costOf(cities, { building: BuildingType.Stables })).toEqual({ luxury: 2 })
        cities.building('philosophy-1').manned = false
        expect(costOf(cities, { building: BuildingType.Stables }).varied).toBe(true)
    })

    it('gives a free house below each one paid for with San Nicolo', () => {
        const table = building((ann) => {
            put(ann.estate, BuildingType.Cathedral, 0, 1, { saint: Saint.Nicolo })
            ann.estate.goods = goods({ grain: 2, fish: 2, wine: 1, gold: 1 })
        })
        const house = (number: number, x: number, payment: Good[], free?: true) => ({
            type: ActionType.Build,
            order: {
                building: BuildingType.House,
                house: number,
                placement: at(x, 2),
                payment,
                ...(free ? { free } : {})
            }
        })
        expect(() => table.act('ann', house(9, 4, [], true))).toThrow(/San Nicolo/)
        table.act('ann', house(10, 4, [Good.Grain, Good.Wine, Good.Gold]))
        expect(() => table.act('ann', house(11, 5, [], true))).toThrow(/San Nicolo/)
        table.act('ann', house(9, 5, [], true))
        expect(() => table.act('ann', house(11, 6, [], true))).toThrow(/San Nicolo/)
        expect(table.player('ann').cities.men()).toBe(10)
        expect(table.hydrated.men(table.player('ann')).free).toBe(10)
    })

    it('razes a cathedral once a round, but never one of Santa Maria or one with graves', () => {
        const setup = (saint: Saint) =>
            building((ann) => {
                put(ann.estate, BuildingType.Theology, 0, 1, { manned: true })
                put(ann.estate, BuildingType.Cathedral, 4, 1, { saint })
                ann.estate.goods = goods({ stone: 3 })
            })
        const raze = { type: ActionType.RazeCathedral }
        expect(() => setup(Saint.Maria).act('ann', raze)).toThrow(/Santa Maria/)
        const table = setup(Saint.Giorgio)
        table.act('ann', raze)
        table.act('ann', {
            type: ActionType.Build,
            order: {
                building: BuildingType.Cathedral,
                saint: Saint.Giorgio,
                placement: at(4, 1),
                payment: [Good.Stone]
            }
        })
        expect(() => table.act('ann', raze)).toThrow(/already razed/)
        const buried = setup(Saint.Giorgio)
        buried.edit((state) =>
            state.getPlayerState('ann').estate.graves.push({ cityId, x: 5, y: 1 })
        )
        expect(() => buried.act('ann', raze)).toThrow(/graves/)
    })

    it('counts a cathedral built and razed in the same round, and the one built after it', () => {
        const table = building((ann) => {
            put(ann.estate, BuildingType.Theology, 0, 1, { manned: true })
            ann.estate.goods = goods({ stone: 6 })
        })
        const cathedral = (saint: Saint) => ({
            type: ActionType.Build,
            order: {
                building: BuildingType.Cathedral,
                saint,
                placement: at(4, 1),
                payment: [Good.Stone]
            }
        })
        table.act('ann', cathedral(Saint.Nicolo))
        table.act('ann', { type: ActionType.RazeCathedral })
        table.act('ann', cathedral(Saint.Giorgio))
        for (const playerId of ['ann', 'ben'])
            table.act(playerId, { type: ActionType.FinishCities })
        const [reveal] = table.last(isRevealCities).metadata?.players ?? []
        expect(reveal.report).toMatchObject({
            razed: Saint.Nicolo,
            built: [
                { type: BuildingType.Cathedral, saint: Saint.Nicolo, payment: [Good.Stone] },
                { type: BuildingType.Cathedral, saint: Saint.Giorgio, payment: [Good.Stone] }
            ]
        })
        expect(table.state.cathedralsBuilt).toBe(2)
    })

    it('clears five graves a round at the Hospital, after which the building works again', () => {
        const table = building((ann) => {
            put(ann.estate, BuildingType.Hospital, 0, 1, { manned: true })
            put(ann.estate, BuildingType.Market, 0, 3)
            ann.estate.graves = [0, 1, 2, 3, 4, 5].map((x) => ({ cityId, x, y: 6 }))
            ann.estate.graves.push({ cityId, x: 0, y: 3 })
        })
        const man = { type: ActionType.ManBuilding, buildingId: 'market-1' }
        expect(() => table.act('ann', man)).toThrow(/graves/)
        const clear = (squares: object[]) => ({ type: ActionType.ClearGraves, squares })
        const row = (from: number, to: number) =>
            Array.from({ length: to - from }, (_unused, index) => ({
                cityId,
                x: from + index,
                y: 6
            }))
        table.act('ann', clear([{ cityId, x: 0, y: 3 }, ...row(0, 3)]))
        table.act('ann', man)
        expect(() => table.act('ann', clear(row(3, 5)))).toThrow(/only 5/)
        table.act('ann', clear(row(3, 4)))
        expect(table.player('ann').cities.graves).toHaveLength(2)
    })

    it('takes a man back until his work there has been put to use', () => {
        const table = building((ann) => {
            put(ann.estate, BuildingType.Hospital, 0, 1, { manned: true })
            put(ann.estate, BuildingType.Philosophy, 0, 3, { manned: true })
            put(ann.estate, BuildingType.University, 3, 3)
            ann.estate.graves = [{ cityId, x: 6, y: 6 }]
            ann.estate.goods = goods({ wine: 2 })
        })
        const recall = (buildingId: string) => ({ type: ActionType.RecallMan, buildingId })
        const free = () => table.hydrated.men(table.player('ann')).free
        const before = free()
        table.act('ann', recall('hospital-1'))
        expect(free()).toBe(before + 1)
        expect(() => table.act('ann', recall('hospital-1'))).toThrow(/no man/)
        table.act('ann', { type: ActionType.ManBuilding, buildingId: 'hospital-1' })
        table.act('ann', {
            type: ActionType.ClearGraves,
            squares: [{ cityId, x: 6, y: 6 }]
        })
        expect(() => table.act('ann', recall('hospital-1'))).toThrow(/his work/)
        table.act('ann', {
            type: ActionType.Build,
            order: {
                building: BuildingType.Stables,
                placement: at(5, 1),
                payment: [Good.Wine, Good.Wine]
            }
        })
        expect(() => table.act('ann', recall('philosophy-1'))).toThrow(/his work/)
        table.act('ann', { type: ActionType.ManBuilding, buildingId: 'university-1' })
        table.act('ann', recall('philosophy-1'))
        expect(() => table.act('ann', recall('university-1'))).toThrow(/his work/)
    })

    it('rearranges with Santa Barbara, moving graves along or onto free ground only', () => {
        const table = building((ann) => {
            put(ann.estate, BuildingType.Cathedral, 0, 1, { saint: Saint.Barbara })
            put(ann.estate, BuildingType.Explorer, 4, 1)
            put(ann.estate, BuildingType.Market, 4, 3)
            ann.estate.graves = [{ cityId, x: 4, y: 1 }]
        })
        const moves = [{ buildingId: 'explorer-1', placement: at(6, 4, 1) }]
        const carried = carriedGraves(table.player('ann').cities, moves)
        expect(carried).toEqual([{ cityId, x: 6, y: 4 }])
        const rearrange = (graves: object[]) => ({ type: ActionType.Rearrange, moves, graves })
        expect(() => table.act('ann', rearrange([]))).toThrow(/stays/)
        expect(() => table.act('ann', rearrange([{ cityId, x: 4, y: 3 }]))).toThrow(
            /cannot be put on a building/
        )
        table.act('ann', rearrange([{ cityId, x: 1, y: 6 }]))
        const { cities } = table.player('ann')
        expect(cities.isSound(cities.building('explorer-1'))).toBe(true)
        expect(cities.buildingAt({ cityId, x: 6, y: 6 })?.id).toBe('explorer-1')
    })

    it('never moves a building onto a grave that lies on the ground', () => {
        const table = building((ann) => {
            put(ann.estate, BuildingType.Cathedral, 0, 1, { saint: Saint.Barbara })
            put(ann.estate, BuildingType.Market, 4, 3)
            ann.estate.graves = [{ cityId, x: 4, y: 1 }]
        })
        const onto = (graves: object[]) => ({
            type: ActionType.Rearrange,
            moves: [{ buildingId: 'market-1', placement: at(4, 1, 0) }],
            graves
        })
        expect(() => table.act('ann', onto([{ cityId, x: 4, y: 1 }]))).toThrow(
            /cannot be put on a building/
        )
        table.act('ann', onto([{ cityId, x: 4, y: 3 }]))
        expect(
            table.player('ann').cities.gravesOn(table.player('ann').cities.building('market-1'))
        ).toBe(0)
    })

    it('lays out a storage of any even size for one wood, while its pieces last', () => {
        const table = building()
        const choose = (width: number, height: number) =>
            choiceProblem(table.hydrated, table.player('ann'), {
                building: BuildingType.Storage,
                size: { width, height }
            })
        expect(choose(3, 3)).toMatch(/two squares/)
        expect(choose(3, 4)).toBeUndefined()
        table.edit((state) => {
            for (const y of [0, 2, 4]) {
                put(state.getPlayerState('ben').estate, BuildingType.Storage, 0, y, {
                    size: { width: 7, height: 2 }
                })
            }
        })
        expect(choose(6, 3)).toBeUndefined()
        expect(choose(4, 6)).toMatch(/not enough/)
    })

    it('gives the last carts to whoever comes first in the order of play', () => {
        const table = settled(3)
        table.edit((state) => {
            for (const player of state.players) {
                mannedHouses(player, 4)
                player.estate.goods = goods({ wood: 2 })
            }
            const cleo = state.getPlayerState('cleo').estate
            cleo.cityIds.push('far', 'farther')
            for (let cart = 0; cart < 19; cart++) {
                const row = Math.floor(cart / 3)
                const city = Math.floor(row / 3)
                const spot = { cityId: cleo.cityIds[city] }
                const y = (row % 3) * 2 + (city === 0 ? 1 : 0)
                put(cleo, BuildingType.CartShop, (cart % 3) * 2, y, spot)
            }
        })
        expect(table.hydrated.supplyLeft(BuildingType.CartShop)).toBe(1)
        for (const [playerId, city] of [
            ['ben', 'city-2'],
            ['ann', 'city-3']
        ]) {
            table.act(playerId, {
                type: ActionType.Build,
                order: {
                    building: BuildingType.CartShop,
                    placement: { cityId: city, x: 0, y: 1, turn: 0 },
                    payment: [Good.Wood]
                }
            })
            table.act(playerId, { type: ActionType.ManBuilding, buildingId: 'cartShop-1' })
        }
        for (const playerId of ['ann', 'ben', 'cleo']) {
            table.act(playerId, { type: ActionType.FinishCities })
        }
        expect(table.player('ann').estate.hasBuilt(BuildingType.CartShop)).toBe(true)
        const ben = table.player('ben')
        expect(ben.estate.hasBuilt(BuildingType.CartShop)).toBe(false)
        expect(table.hydrated.men(ben).free).toBe(4)
    })
})
