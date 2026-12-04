import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { FORT_WAYNE } from '../components/map.js'
import { RailroadId } from '../components/railroads.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { ShareAuctionKind } from '../model/gameState.js'
import { openShareAuction } from '../model/shareAuction.js'
import { Table, holdings } from '../testing/table.js'
import { HydratedPlaceBid } from './placeBid.js'

function openWabashAuction(table: Table) {
    table.edit((state) => {
        const turnPlayerId = state.turnPlayerId()
        state.railroad(RailroadId.Wabash).track = [FORT_WAYNE]
        openShareAuction(state, ShareAuctionKind.Wabash, RailroadId.Wabash, turnPlayerId)
        state.machineState = MachineState.ShareBidding
        state.activePlayerIds = [turnPlayerId]
    })
}

describe('the opening auctions (Initial auctions)', () => {
    it('sell PA, B&O, C&O and NYC in that order, each buyer opening the next', () => {
        const table = new Table(4)
        const [first, second, third, fourth] = [0, 1, 2, 3].map((index) => table.seat(index))
        const buyers = [second, third, fourth, first]
        const opened: [RailroadId | undefined, string | undefined][] = []
        for (const buyer of buyers) {
            opened.push([table.state.shareAuction?.railroadId, table.active])
            while (table.active !== buyer) {
                table.pass()
            }
            table.bid(9)
            while (
                table.state.machineState === MachineState.ShareBidding &&
                table.state.shareAuction?.bidding.highBid === 9
            ) {
                table.pass()
            }
        }
        expect(opened).toEqual([
            [RailroadId.PA, first],
            [RailroadId.BO, second],
            [RailroadId.CO, third],
            [RailroadId.NYC, fourth]
        ])
    })

    it('puts the price into the railroad’s treasury', () => {
        const table = new Table(4)
        const buyer = table.seat(1)
        table.playInitialAuctions({ [RailroadId.PA]: [buyer, 9] })
        const pa = table.hydrated.railroad(RailroadId.PA)
        expect(pa.shares).toEqual(holdings(buyer))
        expect(pa.treasury).toBe(9)
        expect(table.cash(buyer)).toBe(30 - 9)
    })

    it('gives an unbid share to its opener for nothing, recorded by AwardShare', () => {
        const table = new Table(4)
        const opener = table.seat(0)
        for (let pass = 0; pass < 4; pass++) {
            table.pass()
        }
        expect(table.lastAction()).toMatchObject({
            type: ActionType.AwardShare,
            source: ActionSource.System,
            metadata: {
                sale: {
                    railroadId: RailroadId.PA,
                    kind: ShareAuctionKind.Initial,
                    buyerId: opener,
                    price: 0
                }
            }
        })
        expect(table.hydrated.railroad(RailroadId.PA).shares).toEqual(holdings(opener))
        expect(table.cash(opener)).toBe(30)
        expect(table.state.shareAuction?.railroadId).toBe(RailroadId.BO)
    })

    it('makes the PA buyer the turn player after the NYC auction', () => {
        const table = new Table(4)
        const paBuyer = table.seat(2)
        table.playInitialAuctions({
            [RailroadId.PA]: [paBuyer, 7],
            [RailroadId.NYC]: [table.seat(3), 8]
        })
        expect(table.state.machineState).toBe(MachineState.ChoosingDecision)
        expect(table.state.activePlayerIds).toEqual([paBuyer])
        expect(table.hydrated.turnPlayerId()).toBe(paBuyer)
    })
})

describe('bidding (rulings: bidding)', () => {
    it('goes clockwise from the opener, and a pass is final', () => {
        const table = new Table(4)
        const [first, second, third, fourth] = [0, 1, 2, 3].map((index) => table.seat(index))
        expect(table.active).toBe(first)
        table.pass()
        expect(table.active).toBe(second)
        table.bid(7)
        expect(table.active).toBe(third)
        table.bid(8)
        expect(table.active).toBe(fourth)
        table.pass()
        expect(table.active).toBe(second)
        table.bid(9)
        expect(table.active).toBe(third)
        table.pass()
        expect(table.hydrated.railroad(RailroadId.PA).shares).toEqual(holdings(second))
        expect(table.hydrated.railroad(RailroadId.PA).treasury).toBe(9)
    })

    it('refuses a bid under the minimum, or not above the last bid', () => {
        const table = new Table(4)
        expect(() => table.bid(6)).toThrow('The bid must be at least $7')
        table.bid(7)
        expect(() => table.bid(7)).toThrow('The bid must be at least $8')
    })

    it('refuses a bid over the bidder’s cash', () => {
        const table = new Table(4)
        expect(() => table.bid(31)).toThrow('A bid cannot be more than your cash')
    })

    it('refuses a bid in part dollars', () => {
        const table = new Table(4)
        expect(() => table.bid(7.5)).toThrow('Bids are whole dollars')
    })

    it('refuses a bid or a pass out of turn', () => {
        const table = new Table(4)
        const waiting = table.seat(1)
        expect(() => table.act(waiting, { type: ActionType.PlaceBid, amount: 7 })).toThrow(
            'not an active player'
        )
        expect(() => table.act(waiting, { type: ActionType.PassBid })).toThrow(
            'not an active player'
        )
        const bid = new HydratedPlaceBid({
            id: 'early',
            gameId: table.state.gameId,
            source: ActionSource.User,
            type: ActionType.PlaceBid,
            playerId: waiting,
            amount: 7
        })
        expect(() => bid.apply(table.hydrated)).toThrow('It is not your bid')
    })

    it('passes out a player who cannot afford the next bid', () => {
        const table = new Table(4)
        const [first, second, third, fourth] = [0, 1, 2, 3].map((index) => table.seat(index))
        table.edit((state) => {
            state.getPlayerState(third).cash = 8
        })
        table.bid(8)
        expect(table.lastAction()).toMatchObject({
            type: ActionType.PlaceBid,
            playerId: first,
            metadata: { railroadId: RailroadId.PA, withdrawnPlayerIds: [third] }
        })
        expect(table.active).toBe(second)
        table.pass()
        expect(table.active).toBe(fourth)
    })

    it('sells to the last bidder when nobody else can afford more', () => {
        const table = new Table(4)
        const first = table.seat(0)
        table.edit((state) => {
            for (const index of [1, 2, 3]) {
                state.getPlayerState(table.seat(index)).cash = 8
            }
        })
        table.bid(8)
        expect(table.lastAction()).toMatchObject({
            type: ActionType.AwardShare,
            metadata: { sale: { buyerId: first, price: 8 } }
        })
    })
})

describe('the Wabash opening auction (The Wabash)', () => {
    it('asks at least the Wabash’s opening income', () => {
        const table = new Table(4)
        table.playInitialAuctions()
        openWabashAuction(table)
        expect(() => table.bid(0)).toThrow('The bid must be at least $1')
    })

    it('gives an unbid share to its opener for nothing, recorded by AwardShare', () => {
        const table = new Table(4)
        table.playInitialAuctions()
        const opener = table.hydrated.turnPlayerId()
        openWabashAuction(table)
        for (let pass = 0; pass < 4; pass++) {
            table.pass()
        }
        expect(table.lastAction()).toMatchObject({
            type: ActionType.AwardShare,
            source: ActionSource.System,
            metadata: {
                sale: {
                    railroadId: RailroadId.Wabash,
                    kind: ShareAuctionKind.Wabash,
                    buyerId: opener,
                    price: 0
                }
            }
        })
        expect(table.hydrated.railroad(RailroadId.Wabash).shares).toEqual(holdings(opener))
    })
})
