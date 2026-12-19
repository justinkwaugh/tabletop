import { describe, expect, it } from 'vitest'
import { Call, Side, type Announcement } from '@tabletop/doppelkopf'
import { panelFacts, type PanelTable } from './panelFacts.js'
import { announcedBy, announcedText } from './sideText.js'

const said = (playerId: string, call: Call): Announcement => ({
    playerId,
    side: Side.Re,
    call,
    cardsInHand: 11
})

describe('what a player announced', () => {
    it('starts with their side, even when they went straight past it', () => {
        expect(announcedBy([said('a', Call.Side)], 'a')).toBe('Re')
        expect(announcedBy([said('a', Call.No60)], 'a')).toBe('Re, no 60')
        expect(announcedBy([said('a', Call.No90), said('a', Call.Black)], 'a')).toBe(
            'Re, no 90, schwarz'
        )
        expect(announcedBy([said('b', Call.Side)], 'a')).toBeUndefined()
        expect(announcedText(Side.Kontra, Call.Side)).toBe('Kontra')
        expect(announcedText(Side.Kontra, Call.No90)).toBe('Kontra, no 90')
    })
})

describe('a player panel', () => {
    const table = (known?: Side): PanelTable => ({
        dealerId: 'a',
        announcements: [],
        owedSolos: ['a'],
        forehandId: () => 'b',
        publicSideOf: () => known
    })

    it('names the seat’s part in the deal', () => {
        expect(panelFacts(table(), 'a', undefined).seatRoles).toEqual(['Dealer'])
        expect(panelFacts(table(), 'b', undefined).seatRoles).toEqual(['Forehand'])
    })

    it('says who has yet to play a compulsory solo', () => {
        expect(panelFacts(table(), 'a', undefined).owesSolo).toBe(true)
        expect(panelFacts(table(), 'b', undefined).owesSolo).toBe(false)
    })

    it('tells a side once everyone knows it, and before that only to its own player', () => {
        expect(panelFacts(table(), 'a', undefined).standing).toBeUndefined()
        expect(panelFacts(table(), 'a', Side.Re).standing).toBe('Secretly Re')
        expect(panelFacts(table(Side.Re), 'a', Side.Re).standing).toBe('Re')
    })
})
