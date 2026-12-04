import { describe, expect, it } from 'vitest'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import { AuctionKind } from '../model/auction.js'
import { Table } from '../testing/table.js'

const { CRIP } = RailroadId

function initialAuction() {
    const table = new Table(4)
    return { table, seats: table.state.turnManager.turnOrder }
}

describe('placing a bid', () => {
    it('takes a whole-dollar bid of at least the smallest bid and moves to the next bidder', () => {
        const { table, seats } = initialAuction()
        const actions = table.play({ type: ActionType.PlaceBid, amount: 1 })
        expect(actions).toHaveLength(1)
        expect(actions[0]).toHaveProperty('metadata', { withdrawnPlayerIds: [] })
        expect(table.state.auction?.bidding.highBid).toBe(1)
        expect(table.state.machineState).toBe(MachineState.Bidding)
        expect(table.state.activePlayerIds).toEqual([seats[1]])
    })

    it('refuses a bid that does not raise the high bid by at least $1', () => {
        const { table } = initialAuction()
        table.play({ type: ActionType.PlaceBid, amount: 3 })
        expect(() => table.play({ type: ActionType.PlaceBid, amount: 3 })).toThrow(
            'The bid is too low'
        )
    })

    it('refuses a bid above the bidder’s cash', () => {
        const { table } = initialAuction()
        expect(() => table.play({ type: ActionType.PlaceBid, amount: 71 })).toThrow(
            'A bid cannot exceed your cash'
        )
    })

    it('refuses a bid of part of a dollar', () => {
        const { table } = initialAuction()
        expect(() => table.play({ type: ActionType.PlaceBid, amount: 1.5 })).toThrow(
            'Bids are whole dollars'
        )
    })

    it('refuses a bid from a player whose turn to bid it is not', () => {
        const { table, seats } = initialAuction()
        expect(() => table.play({ type: ActionType.PlaceBid, amount: 1 }, seats[2])).toThrow()
    })

    it('drops out every player who cannot afford the next bid and sells to the high bidder', () => {
        const { table, seats } = initialAuction()
        const [buyer, ...others] = seats
        const [bid] = table.play({ type: ActionType.PlaceBid, amount: 70 })
        expect(bid).toHaveProperty('metadata', {
            withdrawnPlayerIds: others,
            sale: { railroadId: CRIP, kind: AuctionKind.InitialOffering, buyerId: buyer, price: 70 }
        })
        expect(table.state.auction).toBeUndefined()
        expect(table.hydrated.getPlayerState(buyer).cash).toBe(0)
        expect(table.hydrated.railroad(CRIP)).toEqual({ id: CRIP, treasury: 70, owners: [buyer] })
    })

    it('hands the railroad’s free first segment to the buyer', () => {
        const { table, seats } = initialAuction()
        table.play({ type: ActionType.PlaceBid, amount: 2 })
        table.play({ type: ActionType.PlaceBid, amount: 5 })
        table.play({ type: ActionType.PassBid })
        table.play({ type: ActionType.PassBid })
        table.play({ type: ActionType.PassBid })
        expect(table.state.machineState).toBe(MachineState.FreeBuild)
        expect(table.state.freeBuild).toEqual({ railroadId: CRIP, playerId: seats[1] })
        expect(table.state.activePlayerIds).toEqual([seats[1]])
        expect(table.hydrated.railroad(CRIP).treasury).toBe(5)
    })
})
