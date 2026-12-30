import { describe, expect, it } from 'vitest'
import { GameStatus } from './game.js'
import { PlayerStatus } from './player.js'
import {
    isReadyToStart,
    normalizePlayerCounts,
    ownerMayStartEarly,
    playerCountsText
} from './playerCounts.js'

function waiting(joined: number, open: number, playerCounts?: number[]) {
    const seats = [
        ...Array<PlayerStatus>(joined).fill(PlayerStatus.Joined),
        ...Array<PlayerStatus>(open).fill(PlayerStatus.Open)
    ]
    return {
        status: GameStatus.WaitingForPlayers,
        players: seats.map((status, index) => ({
            id: `p${index}`,
            isHuman: true,
            name: '',
            status
        })),
        ...(playerCounts ? { playerCounts } : {})
    }
}

describe('starting', () => {
    it('is possible once every seat is joined, even before the game is marked Ready', () => {
        expect(isReadyToStart(waiting(1, 0))).toBe(true)
        expect(isReadyToStart(waiting(2, 1))).toBe(false)
        expect(isReadyToStart({ ...waiting(2, 0), status: GameStatus.WaitingToStart })).toBe(true)
        expect(isReadyToStart({ ...waiting(2, 0), status: GameStatus.Started })).toBe(false)
    })

    it('alone is only for a game listed for one player', () => {
        expect(ownerMayStartEarly(waiting(1, 2, [1, 3]), 1)).toBe(true)
        expect(ownerMayStartEarly(waiting(1, 3, [3, 4]), 1)).toBe(false)
        expect(ownerMayStartEarly(waiting(2, 2, [3, 4]), 1)).toBe(true)
        expect(ownerMayStartEarly(waiting(2, 2, [3, 4]), 3)).toBe(false)
    })
})

describe('normalizePlayerCounts', () => {
    it('sorts and removes repeats', () => {
        expect(normalizePlayerCounts([5, 3, 5])).toEqual([3, 5])
    })

    it('lists nothing for a single count', () => {
        expect(normalizePlayerCounts([4, 4])).toBeUndefined()
    })
})

describe('playerCountsText', () => {
    it.each([
        [[3, 5], 'en', '3 or 5'],
        [[3, 4], 'en', '3 or 4'],
        [[3, 4, 5], 'en', '3–5'],
        [[2, 3, 4, 6], 'en', '2–4 or 6'],
        [[2, 4, 6], 'en', '2, 4, or 6'],
        [[3, 5], 'de', '3 oder 5']
    ])('writes %j in %s as %s', (counts, locale, text) => {
        expect(playerCountsText(counts, locale)).toBe(text)
    })
})
