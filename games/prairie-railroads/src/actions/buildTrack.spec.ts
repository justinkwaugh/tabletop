import { describe, expect, it } from 'vitest'
import { ActionSource } from '@tabletop/common'
import { ActionType } from '../definition/actions.js'
import { MachineState } from '../definition/states.js'
import { RailroadId } from '../maps/types.js'
import { built } from '../testing/state.js'
import { Table } from '../testing/table.js'

const { CRIP, ATSF, KP } = RailroadId

// The CRIP share goes to the player in the given seat for $1, or free to the opener.
function cripSold(buyerSeat = 0) {
    const table = new Table(4)
    const seats = table.state.turnManager.turnOrder
    for (const seat of seats.keys()) {
        table.play(
            seat === buyerSeat && buyerSeat > 0
                ? { type: ActionType.PlaceBid, amount: 1 }
                : { type: ActionType.PassBid }
        )
    }
    return { table, seats }
}

describe('the free first segment', () => {
    it('is the segment the share’s new owner chooses, built at no cost', () => {
        const { table, seats } = cripSold()
        expect(table.validActions(seats[0])).toEqual([ActionType.BuildTrack])
        const [build] = table.play({
            type: ActionType.BuildTrack,
            railroadId: CRIP,
            linkIds: ['ash-hazel']
        })
        expect(build).toHaveProperty('metadata', { cost: 0, income: 2 })
        expect(table.state.track).toEqual(built(CRIP, 'ash-hazel'))
        expect(table.hydrated.railroad(CRIP).treasury).toBe(0)
        expect(table.state.freeBuild).toBeUndefined()
    })

    it('gives the CRIP an income of $1 or $2 by the owner’s choice', () => {
        const incomes = ['ash-birch', 'ash-hazel'].map((linkId) => {
            const { table } = cripSold()
            table.play({ type: ActionType.BuildTrack, railroadId: CRIP, linkIds: [linkId] })
            return table.hydrated.income(CRIP)
        })
        expect(incomes).toEqual([1, 2])
    })

    it('refuses a segment that does not leave one of the railroad’s listed cities', () => {
        const { table } = cripSold()
        expect(() =>
            table.play({ type: ActionType.BuildTrack, railroadId: CRIP, linkIds: ['gum-juniper'] })
        ).toThrow('The free segment must be open and leave one of the railroad’s listed cities')
    })

    it('refuses a segment another railroad has built', () => {
        const { table } = cripSold()
        table.edit((state) => state.track.push(...built(KP, 'ash-birch')))
        expect(() =>
            table.play({ type: ActionType.BuildTrack, railroadId: CRIP, linkIds: ['ash-birch'] })
        ).toThrow('The free segment must be open and leave one of the railroad’s listed cities')
    })

    it('refuses a free segment for another railroad', () => {
        const { table } = cripSold()
        expect(() =>
            table.play({ type: ActionType.BuildTrack, railroadId: ATSF, linkIds: ['ash-hazel'] })
        ).toThrow('This free build belongs to another railroad')
    })

    it('refuses a free build of two segments', () => {
        const { table } = cripSold()
        expect(() =>
            table.play({
                type: ActionType.BuildTrack,
                railroadId: CRIP,
                linkIds: ['ash-birch', 'birch-cedar']
            })
        ).toThrow('The free build is one segment')
    })

    it('refuses a free build by anyone but the share’s new owner', () => {
        const { table, seats } = cripSold()
        expect(() =>
            table.play(
                { type: ActionType.BuildTrack, railroadId: CRIP, linkIds: ['ash-birch'] },
                seats[1]
            )
        ).toThrow()
    })

    it('opens the next initial auction with the share’s owner', () => {
        const { table, seats } = cripSold(1)
        table.play({ type: ActionType.BuildTrack, railroadId: CRIP, linkIds: ['ash-birch'] })
        expect(table.state.machineState).toBe(MachineState.Bidding)
        expect(table.state.auction?.railroadId).toBe(ATSF)
        expect(table.state.auction?.bidding.auctioneerId).toBe(seats[1])
        expect(table.state.activePlayerIds).toEqual([seats[1]])
    })

    it('is built by the game when only one segment is open to it', () => {
        const { table, seats } = cripSold()
        table.play({ type: ActionType.BuildTrack, railroadId: CRIP, linkIds: ['ash-birch'] })
        for (let pass = 0; pass < 3; pass++) {
            table.play({ type: ActionType.PassBid })
        }
        const [pass, build] = table.play({ type: ActionType.PassBid })
        expect(pass.type).toBe(ActionType.PassBid)
        expect(build).toMatchObject({
            type: ActionType.BuildTrack,
            source: ActionSource.System,
            playerId: seats[0],
            railroadId: ATSF,
            linkIds: ['ash-hazel'],
            metadata: { cost: 0, income: 2 }
        })
        expect(table.state.auction?.railroadId).toBe(KP)
    })
})
