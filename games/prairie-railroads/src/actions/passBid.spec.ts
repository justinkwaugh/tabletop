import { describe, expect, it } from 'vitest'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import { AuctionKind } from '../model/auction.js'
import { Table } from '../testing/table.js'

const { CRIP } = RailroadId

describe('passing a bid', () => {
    it('lets the opener of an initial auction pass without bidding', () => {
        const table = new Table(4)
        const seats = table.state.turnManager.turnOrder
        const [pass] = table.play({ type: ActionType.PassBid })
        expect(pass).toHaveProperty('metadata', {})
        expect(table.state.machineState).toBe(MachineState.Bidding)
        expect(table.state.activePlayerIds).toEqual([seats[1]])
    })

    it('keeps a player who passed out for the rest of the auction', () => {
        const table = new Table(4)
        const seats = table.state.turnManager.turnOrder
        table.play({ type: ActionType.PlaceBid, amount: 1 })
        table.play({ type: ActionType.PassBid })
        table.play({ type: ActionType.PlaceBid, amount: 2 })
        table.play({ type: ActionType.PassBid })
        table.play({ type: ActionType.PlaceBid, amount: 3 })
        expect(table.state.activePlayerIds).toEqual([seats[2]])
        expect(table.hydrated.bidding().remainingPlayerIds).toEqual([seats[0], seats[2]])
    })

    it('refuses a pass from a player whose turn to bid it is not', () => {
        const table = new Table(4)
        const seats = table.state.turnManager.turnOrder
        expect(() => table.play({ type: ActionType.PassBid }, seats[1])).toThrow()
    })

    it('sells to the last bidder left', () => {
        const table = new Table(4)
        const seats = table.state.turnManager.turnOrder
        table.play({ type: ActionType.PlaceBid, amount: 4 })
        table.play({ type: ActionType.PassBid })
        table.play({ type: ActionType.PassBid })
        const [pass] = table.play({ type: ActionType.PassBid })
        expect(pass).toHaveProperty('metadata', {
            sale: {
                railroadId: CRIP,
                kind: AuctionKind.InitialOffering,
                buyerId: seats[0],
                price: 4
            }
        })
        expect(table.hydrated.railroad(CRIP)).toEqual({ id: CRIP, treasury: 4, owners: [seats[0]] })
        expect(table.hydrated.getPlayerState(seats[0]).cash).toBe(66)
    })

    it('gives the share free to the opener when every player passes in an initial auction', () => {
        const table = new Table(4)
        const seats = table.state.turnManager.turnOrder
        for (let pass = 0; pass < 3; pass++) {
            table.play({ type: ActionType.PassBid })
        }
        const [last] = table.play({ type: ActionType.PassBid })
        expect(last).toHaveProperty('metadata', {
            sale: {
                railroadId: CRIP,
                kind: AuctionKind.InitialOffering,
                buyerId: seats[0],
                price: 0
            }
        })
        expect(table.hydrated.railroad(CRIP)).toEqual({ id: CRIP, treasury: 0, owners: [seats[0]] })
        expect(table.hydrated.getPlayerState(seats[0]).cash).toBe(70)
        expect(table.state.machineState).toBe(MachineState.FreeBuild)
        expect(table.state.freeBuild).toEqual({ railroadId: CRIP, playerId: seats[0] })
    })
})
