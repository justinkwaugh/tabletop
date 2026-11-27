import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { FORT_WAYNE } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { Decision } from '../components/rules.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { ShareAuctionKind } from '../model/gameState.js'
import { Table } from '../testing/table.js'

function openedTable(): Table {
    const table = new Table(4)
    table.playInitialAuctions({
        [RailroadId.PA]: [table.seat(0), 7],
        [RailroadId.BO]: [table.seat(1), 6],
        [RailroadId.CO]: [table.seat(2), 5],
        [RailroadId.NYC]: [table.seat(3), 8]
    })
    return table
}

function capitalize(table: Table, railroadId?: RailroadId) {
    return table.act(table.active, {
        type: ActionType.Capitalize,
        ...(railroadId ? { railroadId } : {})
    })
}

describe('Capitalization (Capitalization)', () => {
    it('moves its marker one box and opens the share at the computed minimum', () => {
        const table = openedTable()
        const chooser = table.seat(0)
        capitalize(table, RailroadId.NYC)
        expect(table.state.decisions[Decision.Capitalization]).toBe(1)
        expect(table.lastAction()).toMatchObject({
            type: ActionType.Capitalize,
            metadata: { marker: 1, minimum: 4, withdrawnPlayerIds: [] }
        })
        expect(table.state.machineState).toBe(MachineState.ShareBidding)
        expect(table.state.shareAuction).toMatchObject({
            kind: ShareAuctionKind.Capitalization,
            railroadId: RailroadId.NYC,
            bidding: { auctioneerId: chooser }
        })
        expect(table.active).toBe(chooser)
        expect(() => table.bid(3)).toThrow('The bid must be at least $4')
    })

    it('sells to the highest bidder, the price going to the treasury', () => {
        const table = openedTable()
        const buyer = table.seat(1)
        capitalize(table, RailroadId.NYC)
        table.bid(4)
        table.bid(5)
        table.pass()
        table.pass()
        table.pass()
        const nyc = table.hydrated.railroad(RailroadId.NYC)
        expect(nyc.owners).toEqual([table.seat(3), buyer])
        expect(nyc.treasury).toBe(8 + 5)
        expect(table.cash(buyer)).toBe(30 - 6 - 5)
    })

    it('is refused once its marker is in End', () => {
        const table = openedTable()
        table.edit((state) => {
            state.decisions[Decision.Capitalization] = 3
        })
        expect(() => capitalize(table, RailroadId.NYC)).toThrow(
            'The Capitalization marker is in End'
        )
        expect(() => capitalize(table)).toThrow('The Capitalization marker is in End')
    })

    it('is refused for a sold-out railroad', () => {
        const table = openedTable()
        table.edit((state) => {
            state.railroad(RailroadId.PA).owners = [table.seat(0), table.seat(1), table.seat(2)]
        })
        expect(() => capitalize(table, RailroadId.PA)).toThrow('That railroad has no unsold share')
    })

    it('is refused for the Wabash before it opens, and offers it once open', () => {
        const table = openedTable()
        expect(() => capitalize(table, RailroadId.Wabash)).toThrow('The Wabash has not opened')
        table.edit((state) => {
            const wabash = state.railroad(RailroadId.Wabash)
            wabash.track = [FORT_WAYNE]
            wabash.owners = [table.seat(2)]
        })
        capitalize(table, RailroadId.Wabash)
        expect(table.lastAction()).toMatchObject({ metadata: { minimum: 1 } })
    })

    it('is refused out of turn', () => {
        const table = openedTable()
        expect(() =>
            table.act(table.seat(1), { type: ActionType.Capitalize, railroadId: RailroadId.NYC })
        ).toThrow('not an active player')
    })
})

describe('the Capitalization auction (rulings: Capitalization opener and no bid)', () => {
    it('lets the chooser pass, and gives an unbid share to the chooser for nothing', () => {
        const table = openedTable()
        const chooser = table.seat(0)
        capitalize(table, RailroadId.NYC)
        for (let pass = 0; pass < 4; pass++) {
            table.pass()
        }
        expect(table.lastAction()).toMatchObject({
            type: ActionType.AwardShare,
            source: ActionSource.System,
            metadata: {
                sale: {
                    railroadId: RailroadId.NYC,
                    kind: ShareAuctionKind.Capitalization,
                    buyerId: chooser,
                    price: 0
                }
            }
        })
        expect(table.hydrated.railroad(RailroadId.NYC).owners).toEqual([table.seat(3), chooser])
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })

    it('gives the share to the chooser when nobody can afford the minimum', () => {
        const table = openedTable()
        const chooser = table.seat(0)
        table.edit((state) => {
            for (const player of state.players) {
                player.cash = 3
            }
        })
        capitalize(table, RailroadId.NYC)
        expect(table.lastAction()).toMatchObject({
            type: ActionType.AwardShare,
            metadata: { sale: { buyerId: chooser, price: 0 } }
        })
        expect(table.active).toBe(table.seat(1))
    })
})

describe('a Decision that does nothing (rulings: taking a Decision and doing nothing)', () => {
    it('may take Capitalization and offer no share', () => {
        const table = openedTable()
        capitalize(table)
        expect(table.state.decisions[Decision.Capitalization]).toBe(1)
        expect(table.state.shareAuction).toBeUndefined()
        expect(table.lastAction()).toMatchObject({
            metadata: { marker: 1, withdrawnPlayerIds: [] }
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.active).toBe(table.seat(1))
    })
})
