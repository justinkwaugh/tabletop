import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { isAwardShare } from '../actions/awardShare.js'
import { PrairieRuntime } from '../definition/runtime.js'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { AuctionKind } from '../model/auction.js'
import { INITIAL_OFFERING } from '../model/railroads.js'
import { startingCash } from '../model/setup.js'
import { Table, passInitialOffering } from '../testing/table.js'

// The active bidder bids every dollar they have, and each new owner builds the first free
// segment open to it, until the given number of initial shares are sold.
function buyAllIn(table: Table, shares: number) {
    for (let sold = 0; sold < shares; sold++) {
        const cash = table.hydrated.getPlayerState(table.activePlayerId).cash
        table.play({ type: ActionType.PlaceBid, amount: cash })
        buildFirstFree(table)
    }
}

function buildFirstFree(table: Table) {
    const due = table.state.freeBuild
    if (!due) {
        return
    }
    const [linkId] = table.hydrated.freeFirstLinks(due.railroadId)
    table.play({ type: ActionType.BuildTrack, railroadId: due.railroadId, linkIds: [linkId] })
}

describe('an initial auction nobody can bid in', () => {
    it.each([3, 4, 5])(
        'goes free to its opener with %i players once every seat has spent all its cash',
        (count) => {
            const table = new Table(count)
            const seats = table.state.turnManager.turnOrder
            expect(() => buyAllIn(table, count)).not.toThrow()
            const lastBuyer = seats[count - 1]
            passInitialOffering(table)

            const state = table.hydrated
            const cash = startingCash(count)
            INITIAL_OFFERING.slice(0, count).forEach((railroadId, index) => {
                expect(state.railroad(railroadId)).toMatchObject({
                    treasury: cash,
                    owners: [seats[index]]
                })
            })
            for (const railroadId of INITIAL_OFFERING.slice(count)) {
                expect(state.railroad(railroadId)).toMatchObject({
                    treasury: 0,
                    owners: [lastBuyer]
                })
                expect(state.track.some((link) => link.railroadId === railroadId)).toBe(true)
            }
            for (const playerId of seats) {
                expect(state.getPlayerState(playerId).cash).toBe(0)
            }
            expect(state.auction).toBeUndefined()
            expect(state.machineState).toBe(MachineState.ChoosingCard)
            expect(table.turnPlayerId).toBe(lastBuyer)
        }
    )

    it('is a System Action that records each award', () => {
        const table = new Table(3)
        const seats = table.state.turnManager.turnOrder
        const lastBuyer = seats[2]
        buyAllIn(table, 3)
        passInitialOffering(table)

        const awards = table.history.filter((action) => isAwardShare(action))
        expect(awards.map((action) => action.metadata)).toEqual(
            INITIAL_OFFERING.slice(3).map((railroadId) => ({
                sale: {
                    railroadId,
                    kind: AuctionKind.InitialOffering,
                    buyerId: lastBuyer,
                    price: 0
                }
            }))
        )
        for (const award of awards) {
            expect(award).toMatchObject({ source: ActionSource.System, playerId: lastBuyer })
            for (const perspective of [
                { kind: 'spectator' as const },
                ...seats.map((playerId) => ({ kind: 'player' as const, playerId }))
            ]) {
                const shown = PrairieRuntime.visibility.actions.project(award, perspective, {
                    config: {}
                })
                expect(isAwardShare(shown) && shown.metadata).toEqual(award.metadata)
            }
        }
    })

    it('still asks the opener when only the opener can bid, and a pass takes it free', () => {
        const table = new Table(3)
        const [dana, rhys, ann] = table.state.turnManager.turnOrder
        buyAllIn(table, 2)
        table.play({ type: ActionType.PlaceBid, amount: 1 }, ann)
        buildFirstFree(table)

        expect(table.state.machineState).toBe(MachineState.Bidding)
        expect(table.state.auction?.railroadId).toBe(INITIAL_OFFERING[3])
        expect(table.state.activePlayerIds).toEqual([ann])
        expect(table.hydrated.bidding().remainingPlayerIds).toEqual([ann])
        const [pass] = table.play({ type: ActionType.PassBid })
        expect(pass).toHaveProperty('metadata.sale', {
            railroadId: INITIAL_OFFERING[3],
            kind: AuctionKind.InitialOffering,
            buyerId: ann,
            price: 0
        })
        expect(table.hydrated.railroad(INITIAL_OFFERING[3])).toMatchObject({
            treasury: 0,
            owners: [ann]
        })
        expect([dana, rhys].map((id) => table.hydrated.getPlayerState(id).cash)).toEqual([0, 0])
    })

    it('still asks the opener when only the opener can bid, and a bid buys it', () => {
        const table = new Table(3)
        const [, , ann] = table.state.turnManager.turnOrder
        buyAllIn(table, 2)
        table.play({ type: ActionType.PlaceBid, amount: 1 }, ann)
        buildFirstFree(table)

        const [bid] = table.play({ type: ActionType.PlaceBid, amount: 1 })
        expect(bid).toHaveProperty('metadata.sale', {
            railroadId: INITIAL_OFFERING[3],
            kind: AuctionKind.InitialOffering,
            buyerId: ann,
            price: 1
        })
        expect(table.hydrated.railroad(INITIAL_OFFERING[3])).toMatchObject({
            treasury: 1,
            owners: [ann]
        })
        expect(table.hydrated.getPlayerState(ann).cash).toBe(startingCash(3) - 2)
    })
})
