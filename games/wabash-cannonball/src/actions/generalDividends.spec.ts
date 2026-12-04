import { describe, expect, it } from 'vitest'
import { DETROIT, HexKind, MAP_HEXES } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { EndCondition } from '../model/endCheck.js'
import { dividendsPaid } from '../model/economy.js'
import { railroadIncome } from '../model/network.js'
import { holdings, openedTable, type Table } from '../testing/table.js'
import { isPayGeneralDividends } from './payGeneralDividends.js'

// The turn player takes Development, its marker joining Capitalization's in End.
function takeSecondMarkerIntoEnd(table: Table) {
    table.edit((state) => {
        state.decisions[Decision.Capitalization] = 3
        state.decisions[Decision.Development] = 3
    })
    table.act(table.active, { type: ActionType.Develop })
}

function generalDividends(table: Table) {
    return table.processed.filter(isPayGeneralDividends).map((action) => action.metadata)
}

function cashChanges(table: Table, change: () => void): number[] {
    const before = table.state.players.map((player) => player.cash)
    change()
    return table.state.players.map((player, index) => player.cash - (before[index] ?? 0))
}

describe('General Dividends (General Dividends)', () => {
    it('pay each share its railroad’s income divided by the shares sold, rounded up', () => {
        const table = openedTable()
        const [dana, rhys, ann, tovah] = [0, 1, 2, 3].map((index) => table.seat(index))
        table.edit((state) => {
            state.railroad(RailroadId.PA).shares = holdings(dana, rhys)
        })
        const paid = cashChanges(table, () => takeSecondMarkerIntoEnd(table))
        expect(paid).toEqual([4, 4 + 6, 5, 8])
        expect(generalDividends(table)[0]?.payouts).toEqual([
            { playerId: dana, railroadId: RailroadId.PA, shares: 1, amount: 4 },
            { playerId: rhys, railroadId: RailroadId.PA, shares: 1, amount: 4 },
            { playerId: rhys, railroadId: RailroadId.BO, shares: 1, amount: 6 },
            { playerId: tovah, railroadId: RailroadId.NYC, shares: 1, amount: 8 },
            { playerId: ann, railroadId: RailroadId.CO, shares: 1, amount: 5 }
        ])
    })

    it('pay nothing for a railroad with no share sold', () => {
        const table = openedTable()
        table.edit((state) => {
            state.railroad(RailroadId.CO).shares = {}
        })
        const paid = cashChanges(table, () => takeSecondMarkerIntoEnd(table))
        expect(paid[2]).toBe(0)
        const [dividends] = generalDividends(table)
        expect(dividends?.rates).toContainEqual({
            railroadId: RailroadId.CO,
            income: 5,
            perShare: 0
        })
        expect(dividends?.rates).toContainEqual({
            railroadId: RailroadId.Wabash,
            income: 0,
            perShare: 0
        })
        const railroadsPaid = dividends?.payouts.map((payout) => payout.railroadId)
        expect(railroadsPaid).not.toContain(RailroadId.CO)
        expect(railroadsPaid).not.toContain(RailroadId.Wabash)
    })

    it('come from the bank and leave the treasuries alone (rulings: who pays dividends)', () => {
        const table = openedTable()
        const treasuries = table.state.railroads.map((railroad) => railroad.treasury)
        const paid = cashChanges(table, () => takeSecondMarkerIntoEnd(table))
        expect(paid).toEqual([7, 6, 5, 8])
        expect(table.state.railroads.map((railroad) => railroad.treasury)).toEqual(treasuries)
    })

    it('send the markers back to Start, step Detroit, and pass play on when the game goes on', () => {
        const table = openedTable()
        takeSecondMarkerIntoEnd(table)
        expect(generalDividends(table)).toMatchObject([
            { endConditions: [], detroitStep: { from: 1, to: 2, gains: [] } }
        ])
        expect(table.state.decisions).toEqual({
            [Decision.Capitalization]: 0,
            [Decision.Development]: 0,
            [Decision.Expansion]: 0
        })
        expect(table.state.industry[DETROIT]).toBe(1)
        expect(dividendsPaid(table.state)).toBe(1)
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })

    it('give each railroad in Detroit 1 more income at its step, after paying', () => {
        const table = openedTable()
        table.edit((state) => {
            state.railroad(RailroadId.BO).track.push(DETROIT)
        })
        const income = railroadIncome(table.hydrated, RailroadId.BO)
        const paid = cashChanges(table, () => takeSecondMarkerIntoEnd(table))
        expect(paid[1]).toBe(income)
        expect(generalDividends(table)[0]?.detroitStep?.gains).toEqual([
            { railroadId: RailroadId.BO, income: 1, treasury: 0 }
        ])
        expect(railroadIncome(table.hydrated, RailroadId.BO)).toBe(income + 1)
    })

    it('leave the markers and Detroit alone when the game ends (rulings: the end check comes before Detroit’s step)', () => {
        const table = openedTable()
        const developable: readonly HexKind[] = [HexKind.City, HexKind.Mine, HexKind.Timber]
        table.edit((state) => {
            state.developed = MAP_HEXES.filter((hex) => developable.includes(hex.kind))
                .slice(0, 17)
                .map((hex) => hex.id)
        })
        takeSecondMarkerIntoEnd(table)
        const [dividends] = generalDividends(table)
        expect(dividends?.endConditions).toEqual([EndCondition.DevelopmentCubes])
        expect(dividends?.detroitStep).toBeUndefined()
        expect(table.state.industry[DETROIT]).toBe(0)
        expect(table.state.decisions[Decision.Development]).toBe(4)
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
    })

    it('end the game at the next General Dividends once Detroit steps to its last box (rulings: the end check comes before Detroit’s step)', () => {
        const table = openedTable()
        table.edit((state) => {
            state.industry[DETROIT] = 6
        })
        takeSecondMarkerIntoEnd(table)
        expect(generalDividends(table)).toMatchObject([
            { cycle: 1, endConditions: [], detroitStep: { from: 7, to: 8 } }
        ])
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        takeSecondMarkerIntoEnd(table)
        expect(generalDividends(table)[1]?.endConditions).toEqual([EndCondition.DetroitDeveloped])
        expect(generalDividends(table)[1]?.cycle).toBe(2)
        // The last General Dividends end the last cycle and start no other.
        expect(
            table.state.cycles.series.map((cycle) => [cycle.number, cycle.end !== undefined])
        ).toEqual([
            [1, true],
            [2, true]
        ])
        expect(table.state.machineState).toBe(MachineState.EndOfGame)
    })
})
