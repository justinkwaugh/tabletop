import { describe, expect, it } from 'vitest'
import { BidColour, Contract, MachineState } from '@tabletop/vira'
import { seatStanding } from './standing.js'

const auction = {
    bidderId: 'c',
    passedIds: ['b'],
    gokPasses: [],
    high: { playerId: 'a', bid: { contract: Contract.SevenSpel, colour: BidColour.Colour } }
}

describe('a seat’s standing', () => {
    it('in the auction shows the high bid and who has passed', () => {
        const table = { machineState: MachineState.Bidding, auction }
        expect(seatStanding(table, 'a')).toEqual({ text: '7-spel in color', declarer: false })
        expect(seatStanding(table, 'b')).toEqual({ text: 'Passed', declarer: false })
        expect(seatStanding(table, 'c')).toBeUndefined()
    })

    it('after the auction marks the declarer and the defenders', () => {
        const table = { machineState: MachineState.Playing, declarerId: 'a', auction }
        expect(seatStanding(table, 'a')).toEqual({ text: 'Declarer', declarer: true })
        expect(seatStanding(table, 'b')).toEqual({ text: 'Defender', declarer: false })
        expect(seatStanding(table, 'c')).toEqual({ text: 'Defender', declarer: false })
    })

    it('marks nobody before there is a declarer', () => {
        const table = { machineState: MachineState.Dealing, auction }
        expect(seatStanding(table, 'a')).toBeUndefined()
    })
})
