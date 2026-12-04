import { describe, expect, it } from 'vitest'
import { ActionType, RailroadId } from '@tabletop/wabash-cannonball'
import { act, hydrated, onTheClock, openedTable, startTable } from '$lib/testing/sessionHarness.js'
import { waitingLine } from './waiting.js'

function nameOf(playerId: string): string {
    return playerId.charAt(0).toUpperCase() + playerId.slice(1)
}

describe('the waiting line', () => {
    it('names the bidder to act in an auction', () => {
        const table = startTable(4)
        expect(waitingLine(hydrated(table), nameOf)).toBe(`${nameOf(onTheClock(table))} is bidding`)
    })

    it('names the player choosing a Decision', () => {
        expect(waitingLine(hydrated(openedTable()), nameOf)).toBe('Dana is choosing a Decision')
    })

    it('names the player building and the railroad they build', () => {
        const table = act(openedTable(), { type: ActionType.Expand, railroadId: RailroadId.PA })
        expect(waitingLine(hydrated(table), nameOf)).toBe('Dana is building PA track')
    })
})
