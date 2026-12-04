import { describe, expect, it } from 'vitest'
import { CHICAGO, FORT_WAYNE } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { buildCost } from '../model/expansion.js'
import { ShareAuctionKind } from '../model/gameState.js'
import { railroadIncome } from '../model/network.js'
import { holdings, openedTable, type Table } from '../testing/table.js'
import { isOpenWabash } from './openWabash.js'
import { isPayChicagoDividend } from './payChicagoDividend.js'

// Farms next to Chicago and to Fort Wayne, in a line: Fort Wayne, FARM_EAST, FARM_WEST, Chicago.
const FARM_EAST = 'c02r03'
const FARM_WEST = 'c01r02'
const OTHER_CHICAGO_FARM = 'c00r03'

// The first seat holds two PA shares and the second seat one; PA runs from its start city to
// the farm next to Chicago and expands into the hexes given, then ends its Expansion.
function expandPa(table: Table, hexIds: string[]) {
    table.edit((state) => {
        const pa = state.railroad(RailroadId.PA)
        pa.track.push(FARM_EAST, FARM_WEST)
        pa.treasury = 20
        pa.shares = holdings(table.seat(0), table.seat(1), table.seat(0))
    })
    table.act(table.active, { type: ActionType.Expand, railroadId: RailroadId.PA })
    for (const hexId of hexIds) {
        table.act(table.active, { type: ActionType.BuildTrack, hexId })
    }
    table.act(table.active, { type: ActionType.EndExpansion })
}

function chicagoDividends(table: Table) {
    return table.processed.filter(isPayChicagoDividend).map((action) => action.metadata)
}

function wabashOpenings(table: Table) {
    return table.processed.filter(isOpenWabash).map((action) => action.metadata)
}

function passOutWabashAuction(table: Table) {
    while (table.state.machineState === MachineState.ShareBidding) {
        table.pass()
    }
}

describe('the Chicago Dividend (Chicago Dividend)', () => {
    it('pays each share the income divided by the shares sold, rounded down', () => {
        const table = openedTable()
        const [dana, rhys] = [table.seat(0), table.seat(1)]
        const before = [table.cash(dana), table.cash(rhys)]
        expandPa(table, [CHICAGO])
        expect(chicagoDividends(table)).toEqual([
            {
                railroadId: RailroadId.PA,
                income: 14,
                perShare: 4,
                payouts: [
                    { playerId: dana, railroadId: RailroadId.PA, shares: 2, amount: 8 },
                    { playerId: rhys, railroadId: RailroadId.PA, shares: 1, amount: 4 }
                ]
            }
        ])
        expect([table.cash(dana), table.cash(rhys)]).toEqual([before[0] + 8, before[1] + 4])
    })

    it('comes from the bank and leaves the treasury alone (rulings: who pays dividends)', () => {
        const table = openedTable()
        const cash = table.state.players.map((player) => player.cash)
        expandPa(table, [CHICAGO])
        const paid = table.state.players.map((player, index) => player.cash - (cash[index] ?? 0))
        expect(paid).toEqual([8, 4, 0, 0])
        expect(table.hydrated.railroad(RailroadId.PA).treasury).toBe(20 - 3)
    })

    it('counts track built after Chicago in the same Expansion (rulings: when the Chicago Dividend and the Wabash opening happen)', () => {
        const table = openedTable()
        expandPa(table, [CHICAGO, FORT_WAYNE])
        expect(chicagoDividends(table)).toMatchObject([{ income: 15, perShare: 5 }])
    })

    it('is paid by every railroad that enters Chicago, but only the first opens the Wabash', () => {
        const table = openedTable()
        expandPa(table, [CHICAGO])
        passOutWabashAuction(table)
        expect(table.active).toBe(table.seat(1))
        table.edit((state) => {
            const bo = state.railroad(RailroadId.BO)
            bo.track.push(OTHER_CHICAGO_FARM)
            bo.treasury = 20
        })
        table.act(table.active, { type: ActionType.Expand, railroadId: RailroadId.BO })
        table.act(table.active, { type: ActionType.BuildTrack, hexId: CHICAGO })
        table.act(table.active, { type: ActionType.EndExpansion })
        expect(chicagoDividends(table).map((paid) => paid?.railroadId)).toEqual([
            RailroadId.PA,
            RailroadId.BO
        ])
        expect(wabashOpenings(table)).toHaveLength(1)
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(2))
    })
})

describe('the Wabash opening (The Wabash)', () => {
    it('puts the Wabash in Fort Wayne at income 1 right after the first Chicago Dividend', () => {
        const table = openedTable()
        const dana = table.seat(0)
        expandPa(table, [CHICAGO])
        const types = table.processed.map((action) => action.type)
        expect(types.indexOf(ActionType.PayChicagoDividend)).toBeLessThan(
            types.indexOf(ActionType.OpenWabash)
        )
        expect(table.hydrated.railroad(RailroadId.Wabash).track).toEqual([FORT_WAYNE])
        expect(railroadIncome(table.hydrated, RailroadId.Wabash)).toBe(1)
        expect(table.state.shareAuction).toMatchObject({
            kind: ShareAuctionKind.Wabash,
            railroadId: RailroadId.Wabash
        })
        expect(wabashOpenings(table)).toEqual([
            { income: 1, openerId: dana, minimumBid: 1, withdrawnPlayerIds: [] }
        ])
        expect(table.active).toBe(dana)
    })

    it('opens at income 3 and asks at least $3 when Fort Wayne is developed (rulings: the Wabash’s opening minimum bid)', () => {
        const table = openedTable()
        table.edit((state) => {
            state.developed.push(FORT_WAYNE)
        })
        expandPa(table, [CHICAGO])
        expect(wabashOpenings(table)).toMatchObject([{ income: 3, minimumBid: 3 }])
        expect(() => table.bid(2)).toThrow('The bid must be at least $3')
    })

    it('takes Fort Wayne for nothing when others are there, and later builders count it (rulings: the Wabash opens in a shared Fort Wayne)', () => {
        const table = openedTable()
        table.edit((state) => {
            state.railroad(RailroadId.BO).track.push(FORT_WAYNE)
        })
        const boIncome = railroadIncome(table.hydrated, RailroadId.BO)
        expandPa(table, [CHICAGO])
        const state = table.hydrated
        expect(state.railroad(RailroadId.Wabash).track).toEqual([FORT_WAYNE])
        expect(state.railroad(RailroadId.Wabash).treasury).toBe(0)
        expect(railroadIncome(state, RailroadId.BO)).toBe(boIncome)
        expect(buildCost(state, RailroadId.NYC, FORT_WAYNE)).toBe(3)
    })

    it('gives an unbid Wabash share to the current player, then play passes to the next player', () => {
        const table = openedTable()
        expandPa(table, [CHICAGO])
        passOutWabashAuction(table)
        expect(table.hydrated.railroad(RailroadId.Wabash).shares).toEqual(holdings(table.seat(0)))
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })

    it('sells the Wabash share to the high bidder, then play passes to the next player', () => {
        const table = openedTable()
        const ann = table.seat(2)
        const cash = table.cash(ann)
        expandPa(table, [CHICAGO])
        table.pass()
        table.pass()
        table.bid(2)
        table.pass()
        const state = table.hydrated
        expect(state.railroad(RailroadId.Wabash).shares).toEqual(holdings(ann))
        expect(state.railroad(RailroadId.Wabash).treasury).toBe(2)
        expect(table.cash(ann)).toBe(cash - 2)
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })
})
