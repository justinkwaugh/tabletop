import { describe, expect, it } from 'vitest'
import { availableCalls, Call, Calls, heldCalls, Side, type Announcement } from './announcements.js'

const said = (side: Side, call: Call, cardsInHand: number): Announcement => ({
    playerId: side,
    side,
    call,
    cardsInHand
})

const calls = (
    announcements: Announcement[],
    side: Side,
    cardsInHand: number,
    handSize = 12
): Call[] => availableCalls(announcements, { side, cardsInHand, handSize })

describe('when an announcement may be made', () => {
    it('allows a first call, and any higher one at once, down to 11 cards', () => {
        expect(calls([], Side.Re, 12)).toEqual(Calls)
        expect(calls([], Side.Re, 11)).toEqual(Calls)
        expect(calls([], Side.Re, 10)).toEqual([])
    })

    it('allows each further call with one card fewer', () => {
        const re = [said(Side.Re, Call.Side, 11)]
        expect(calls(re, Side.Re, 10)).toEqual([Call.No90, Call.No60, Call.No30, Call.Black])
        expect(calls(re, Side.Re, 9)).toEqual([])
        const no90 = [...re, said(Side.Re, Call.No90, 10)]
        expect(calls(no90, Side.Re, 9)).toEqual([Call.No60, Call.No30, Call.Black])
        const no30 = [said(Side.Re, Call.No30, 11)]
        expect(calls(no30, Side.Re, 7)).toEqual([Call.Black])
        expect(calls(no30, Side.Re, 6)).toEqual([])
        expect(calls([said(Side.Re, Call.Black, 11)], Side.Re, 11)).toEqual([])
    })

    it('never lets a missed call be made up by a higher one', () => {
        expect(calls([], Side.Re, 8)).toEqual([])
        expect(calls([said(Side.Re, Call.Side, 11)], Side.Re, 8)).toEqual([])
    })

    it('lets a side reply with one card fewer than the call it answers needed', () => {
        expect(calls([said(Side.Re, Call.Side, 11)], Side.Kontra, 10)).toEqual([Call.Side])
        expect(calls([said(Side.Re, Call.Side, 11)], Side.Kontra, 9)).toEqual([])
        expect(calls([said(Side.Re, Call.No60, 12)], Side.Kontra, 8)).toEqual([Call.Side])
        expect(calls([said(Side.Re, Call.No60, 12)], Side.Kontra, 7)).toEqual([])
    })

    it('lets a side that replied late announce nothing more', () => {
        const replied = [said(Side.Re, Call.No90, 11), said(Side.Kontra, Call.Side, 10)]
        expect(calls(replied, Side.Kontra, 10)).toEqual([])
    })

    it('moves every limit down two cards without nines', () => {
        expect(calls([], Side.Re, 9, 10)).toEqual(Calls)
        expect(calls([], Side.Re, 8, 10)).toEqual([])
        expect(calls([said(Side.Re, Call.No30, 9)], Side.Re, 5, 10)).toEqual([Call.Black])
    })
})

describe('what a side is held to', () => {
    it('includes every call it skipped', () => {
        expect(heldCalls([said(Side.Re, Call.No60, 11)], Side.Re)).toEqual([
            Call.Side,
            Call.No90,
            Call.No60
        ])
        expect(heldCalls([said(Side.Re, Call.No60, 11)], Side.Kontra)).toEqual([])
    })
})
