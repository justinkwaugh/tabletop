import { describe, expect, it } from 'vitest'
import { CHICAGO, NEW_YORK, PITTSBURGH, type HexId } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { developmentCubesLeft } from '../model/development.js'
import { railroadIncome } from '../model/network.js'
import { openedTable, type Table } from '../testing/table.js'

const BUFFALO = 'buffalo'
const FARM = 'c18r04'
const TIMBER = 'c17r03'
const MINE = 'c13r04'

function develop(table: Table, hexId?: HexId) {
    return table.act(table.active, { type: ActionType.Develop, ...(hexId ? { hexId } : {}) })
}

function enter(table: Table, hexId: HexId, railroadIds: RailroadId[]) {
    table.edit((state) => {
        for (const railroadId of railroadIds) {
            state.railroad(railroadId).track.push(hexId)
        }
    })
}

function incomes(table: Table, railroadIds: RailroadId[]): number[] {
    const state = table.hydrated
    return railroadIds.map((railroadId) => railroadIncome(state, railroadId))
}

describe('Development (Development)', () => {
    it('moves its marker one box and puts a cube on a city, each railroad there gaining the difference', () => {
        const table = openedTable()
        enter(table, BUFFALO, [RailroadId.PA, RailroadId.NYC])
        const before = incomes(table, [RailroadId.PA, RailroadId.NYC])
        develop(table, BUFFALO)
        expect(table.state.decisions[Decision.Development]).toBe(1)
        expect(table.state.developed).toEqual([BUFFALO])
        expect(developmentCubesLeft(table.hydrated)).toBe(19)
        expect(incomes(table, [RailroadId.PA, RailroadId.NYC])).toEqual(
            before.map((income) => income + 2)
        )
        expect(table.lastAction()).toMatchObject({
            type: ActionType.Develop,
            hexId: BUFFALO,
            metadata: {
                marker: 1,
                developmentCube: true,
                effects: [
                    { railroadId: RailroadId.PA, income: 2, treasury: 0 },
                    { railroadId: RailroadId.NYC, income: 2, treasury: 0 }
                ]
            }
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })

    it('pays $2 into the treasury of the railroad in a developed timber (rulings: timber pays the railroad there)', () => {
        const table = openedTable()
        enter(table, TIMBER, [RailroadId.NYC])
        const treasury = table.hydrated.railroad(RailroadId.NYC).treasury
        develop(table, TIMBER)
        expect(table.hydrated.railroad(RailroadId.NYC).treasury).toBe(treasury + 2)
        expect(table.lastAction()).toMatchObject({
            metadata: {
                developmentCube: true,
                effects: [{ railroadId: RailroadId.NYC, income: 0, treasury: 2 }]
            }
        })
    })

    it('gives the railroad in a developed mine 2 more income (rulings: mine income)', () => {
        const table = openedTable()
        enter(table, MINE, [RailroadId.BO])
        const [before] = incomes(table, [RailroadId.BO])
        develop(table, MINE)
        expect(incomes(table, [RailroadId.BO])).toEqual([(before ?? 0) + 2])
        expect(table.state.developed).toEqual([MINE])
    })

    it('steps an industrial city’s marker with no cube, each railroad there gaining the difference', () => {
        const table = openedTable()
        enter(table, PITTSBURGH, [RailroadId.NYC, RailroadId.CO])
        const before = incomes(table, [RailroadId.NYC, RailroadId.CO])
        develop(table, PITTSBURGH)
        expect(table.state.industry[PITTSBURGH]).toBe(1)
        expect(table.state.developed).toEqual([])
        expect(incomes(table, [RailroadId.NYC, RailroadId.CO])).toEqual(
            before.map((income) => income + 2)
        )
        expect(table.lastAction()).toMatchObject({
            metadata: {
                developmentCube: false,
                industryStep: { from: 4, to: 6 },
                effects: [
                    { railroadId: RailroadId.NYC, income: 2, treasury: 0 },
                    { railroadId: RailroadId.CO, income: 2, treasury: 0 }
                ]
            }
        })
    })

    it('is refused for a hex with no track', () => {
        const table = openedTable()
        expect(() => develop(table, BUFFALO)).toThrow('No railroad has track there')
    })

    it('is refused for a hex already developed', () => {
        const table = openedTable()
        enter(table, BUFFALO, [RailroadId.PA])
        table.edit((state) => {
            state.developed.push(BUFFALO)
        })
        expect(() => develop(table, BUFFALO)).toThrow('That hex is already developed')
    })

    it('is refused for a farm, Chicago and a start city', () => {
        const table = openedTable()
        enter(table, FARM, [RailroadId.PA])
        enter(table, CHICAGO, [RailroadId.PA])
        for (const hexId of [FARM, CHICAGO, NEW_YORK]) {
            expect(() => develop(table, hexId)).toThrow('That hex is never developed')
        }
    })

    it('is refused for an industrial city at its last box', () => {
        const table = openedTable()
        enter(table, PITTSBURGH, [RailroadId.CO])
        table.edit((state) => {
            state.industry[PITTSBURGH] = 2
        })
        expect(() => develop(table, PITTSBURGH)).toThrow('That industrial city is at its last box')
    })

    it('is refused once its marker is in End', () => {
        const table = openedTable()
        enter(table, BUFFALO, [RailroadId.PA])
        table.edit((state) => {
            state.decisions[Decision.Development] = 4
        })
        expect(() => develop(table, BUFFALO)).toThrow('The Development marker is in End')
    })

    it('may be taken with no hex developed (rulings: taking a Decision and doing nothing)', () => {
        const table = openedTable()
        develop(table)
        expect(table.state.decisions[Decision.Development]).toBe(1)
        expect(table.state.developed).toEqual([])
        expect(table.lastAction()).toMatchObject({ metadata: { marker: 1, effects: [] } })
        expect(table.active).toBe(table.seat(1))
    })
})
